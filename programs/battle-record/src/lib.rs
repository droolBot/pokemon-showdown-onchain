//! One account per devnet battle, holding every turn of it in words. The battle server opens it on
//! Solana and delegates it to a MagicBlock Ephemeral Rollup; each turn is written there as it is
//! played (no fee, ~10 ms blocks); when the battle ends the result is written and the account is
//! committed back to Solana. No instruction edits or closes a finished record, so it stays.
//!
//! `write` and `finish` work on Solana too: when MagicBlock can't be reached, the server saves the
//! finished battle to a second record there without ever delegating it.
//!
//! The turns sit behind the `BattleRecord` header as a borsh `Vec<String>` (idl.json lists them as
//! its last field) and are written as raw bytes, so a write never has to parse a whole battle.
use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;

declare_id!("Azvhui72c4V35D7SiJihig5VwrdBjDxRxqmUigTuCMdD");

pub const BATTLE_SEED: &[u8] = b"battle";

#[ephemeral]
#[program]
pub mod battle_record {
    use super::*;

    /// Solana: create the record with room for `space` bytes of turns. `match_key` only picks the address.
    pub fn open(
        ctx: Context<Open>,
        _match_key: [u8; 32],
        match_id: String,
        player1: Pubkey,
        player2: Pubkey,
        _space: u16,
    ) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        b.authority = ctx.accounts.authority.key();
        b.player1 = player1;
        b.player2 = player2;
        b.match_id = match_id;
        Ok(())
    }

    /// Solana: hand the record to the ER validator passed as the first remaining account.
    pub fn delegate(ctx: Context<DelegateBattle>, match_key: [u8; 32]) -> Result<()> {
        let authority = ctx.accounts.authority.key();
        ctx.accounts.delegate_battle(
            &ctx.accounts.authority,
            &[BATTLE_SEED, authority.as_ref(), match_key.as_ref()],
            DelegateConfig {
                validator: ctx.remaining_accounts.first().map(|a| a.key()),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    /// Replace the turns from byte `at` on. `lines` is borsh strings back to back and `turns` the
    /// new total, so sending a turn twice, or late with the next one, leaves the same record.
    pub fn write(ctx: Context<Write>, at: u32, turns: u32, lines: Vec<u8>) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        require!(b.result == Outcome::Playing, BattleError::Finished);
        require!(at <= b.used, BattleError::Gap);
        b.used = at + lines.len() as u32;
        let start = b.turns_at();
        let info = b.to_account_info();
        let mut data = info.try_borrow_mut_data()?;
        let from = start + 4 + at as usize;
        data.get_mut(from..from + lines.len())
            .ok_or(BattleError::Full)?
            .copy_from_slice(&lines);
        data[start..start + 4].copy_from_slice(&turns.to_le_bytes());
        Ok(())
    }

    /// Set the result and the hash of the full battle log. Nothing can be written after this.
    pub fn finish(ctx: Context<Write>, result: Outcome, log_hash: [u8; 32]) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        require!(b.result == Outcome::Playing, BattleError::Finished);
        require!(result != Outcome::Playing, BattleError::NotFinished);
        b.result = result;
        b.log_hash = log_hash;
        Ok(())
    }

    /// Rollup: commit the finished record to Solana and undelegate it.
    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        require!(
            ctx.accounts.battle.result != Outcome::Playing,
            BattleError::NotFinished
        );
        MagicIntentBundleBuilder::new(
            ctx.accounts.authority.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.battle.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// Solana: cut the space a finished battle didn't use and return its rent.
    pub fn trim(ctx: Context<Trim>) -> Result<()> {
        let b = &ctx.accounts.battle;
        require!(b.result != Outcome::Playing, BattleError::NotFinished);
        let size = b.turns_at() + 4 + b.used as usize;
        let info = b.to_account_info();
        info.resize(size)?;
        let spare = info
            .lamports()
            .saturating_sub(Rent::get()?.minimum_balance(size));
        b.sub_lamports(spare)?;
        ctx.accounts.authority.add_lamports(spare)?;
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(match_key: [u8; 32], match_id: String, player1: Pubkey, player2: Pubkey, space: u16)]
pub struct Open<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + BattleRecord::INIT_SPACE + 4 + space as usize,
        seeds = [BATTLE_SEED, authority.key().as_ref(), match_key.as_ref()],
        bump
    )]
    pub battle: Account<'info, BattleRecord>,
    pub system_program: Program<'info, System>,
}

#[delegate]
#[derive(Accounts)]
#[instruction(match_key: [u8; 32])]
pub struct DelegateBattle<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: the battle record (seeds checked); ownership moves to the delegation program
    #[account(mut, del, seeds = [BATTLE_SEED, authority.key().as_ref(), match_key.as_ref()], bump)]
    pub battle: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct Write<'info> {
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub battle: Account<'info, BattleRecord>,
}

#[commit]
#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub battle: Account<'info, BattleRecord>,
}

#[derive(Accounts)]
pub struct Trim<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub battle: Account<'info, BattleRecord>,
}

#[account]
#[derive(InitSpace)]
pub struct BattleRecord {
    /// The battle server key, the only one that can write here.
    pub authority: Pubkey,
    pub player1: Pubkey,
    pub player2: Pubkey,
    pub result: Outcome,
    /// sha256 of the full battle log, which the app serves by match id. Zero until the battle ends.
    pub log_hash: [u8; 32],
    /// Bytes of turns written.
    pub used: u32,
    #[max_len(36)]
    pub match_id: String,
}

impl BattleRecord {
    /// Where the turns start: right after the match id, which never changes.
    fn turns_at(&self) -> usize {
        8 + 32 * 3 + 1 + 32 + 4 + 4 + self.match_id.len()
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum Outcome {
    Playing,
    Player1Won,
    Player2Won,
    Tie,
}

#[error_code]
pub enum BattleError {
    #[msg("the battle is already finished")]
    Finished,
    #[msg("the battle is not finished")]
    NotFinished,
    #[msg("earlier turns are missing")]
    Gap,
    #[msg("the record is full")]
    Full,
}
