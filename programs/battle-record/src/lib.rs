//! One account per staked battle. The battle server opens it on Solana and delegates it to a
//! MagicBlock Ephemeral Rollup; every turn is written there (no fee, ~10 ms blocks); the last
//! write records the winner and commits + undelegates the account, so the result lands back on
//! Solana next to the escrow payout.
//!
//! `turn_hash` chains the battle log: h = sha256(h || sha256(salt || chunk)) for each chunk of the
//! log that ends at a `|turn|` line, then once more for the tail after the last turn. `salt` is a
//! random value the server keeps to itself until `finish` writes it, so a turn's digest can't be
//! matched against guesses (an opponent's exact HP) while the battle runs. `log_hash` is sha256 of
//! the whole log, the hash the app's verify endpoint serves.
use anchor_lang::prelude::*;
use solana_sha256_hasher::hashv;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;

declare_id!("Azvhui72c4V35D7SiJihig5VwrdBjDxRxqmUigTuCMdD");

pub const BATTLE_SEED: &[u8] = b"battle";

#[ephemeral]
#[program]
pub mod battle_record {
    use super::*;

    /// Solana: create the record. `match_key` = sha256(the app's match id).
    pub fn open(ctx: Context<Open>, match_key: [u8; 32], p1: Pubkey, p2: Pubkey) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        b.authority = ctx.accounts.authority.key();
        b.match_key = match_key;
        b.p1 = p1;
        b.p2 = p2;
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

    /// Rollup: fold one turn's log digest into the running hash.
    pub fn record_turn(ctx: Context<RecordTurn>, turn: u32, digest: [u8; 32]) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        require!(!b.finished, BattleError::Finished);
        require!(turn > b.turns, BattleError::OutOfOrder);
        b.turns = turn;
        b.turn_hash = hashv(&[&b.turn_hash, &digest]).to_bytes();
        Ok(())
    }

    /// Rollup: write the result, then commit and undelegate so it settles on Solana.
    pub fn finish(
        ctx: Context<Finish>,
        winner: Option<Pubkey>,
        tail_digest: [u8; 32],
        log_hash: [u8; 32],
        salt: [u8; 32],
    ) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        require!(!b.finished, BattleError::Finished);
        require!(
            winner.map_or(true, |w| w == b.p1 || w == b.p2),
            BattleError::NotAPlayer
        );
        b.turn_hash = hashv(&[&b.turn_hash, &tail_digest]).to_bytes();
        b.winner = winner;
        b.log_hash = log_hash;
        b.salt = salt;
        b.finished = true;
        b.exit(&crate::ID)?; // serialize before the commit reads the account
        MagicIntentBundleBuilder::new(
            ctx.accounts.authority.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.battle.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(match_key: [u8; 32])]
pub struct Open<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + Battle::INIT_SPACE,
        seeds = [BATTLE_SEED, authority.key().as_ref(), match_key.as_ref()],
        bump
    )]
    pub battle: Account<'info, Battle>,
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
pub struct RecordTurn<'info> {
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub battle: Account<'info, Battle>,
}

#[commit]
#[derive(Accounts)]
pub struct Finish<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub battle: Account<'info, Battle>,
}

#[account]
#[derive(InitSpace)]
pub struct Battle {
    /// The battle server key that may write turns and the result.
    pub authority: Pubkey,
    pub match_key: [u8; 32],
    pub p1: Pubkey,
    pub p2: Pubkey,
    pub turns: u32,
    pub turn_hash: [u8; 32],
    pub log_hash: [u8; 32],
    /// Zero until the battle ends.
    pub salt: [u8; 32],
    /// None with `finished` = a tie.
    pub winner: Option<Pubkey>,
    pub finished: bool,
}

#[error_code]
pub enum BattleError {
    #[msg("turns must be written in order")]
    OutOfOrder,
    #[msg("the battle is already finished")]
    Finished,
    #[msg("the winner must be one of the two players")]
    NotAPlayer,
}
