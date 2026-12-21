/** The docs' table of contents: tabs → groups → [path, sidebar title]. Page order = reading order. */
export const DOCS_NAV = [
  {
    tab: 'Guide',
    groups: [
      { group: 'Get started', pages: [['/docs', 'Introduction'], ['/docs/quickstart', 'Quickstart'], ['/docs/sign-in', 'Sign in'], ['/docs/dashboard', 'Dashboard'], ['/docs/devnet', 'Devnet and test SOL']] },
      { group: 'Cards', pages: [['/docs/cards/collection', 'Collection'], ['/docs/cards/how-cards-become-pokemon', 'Card to Pokémon'], ['/docs/cards/market', 'Market'], ['/docs/cards/pokedex', 'Pokédex'], ['/docs/cards/add-card', 'Add a card']] },
      { group: 'Battles', pages: [['/docs/battles/team', 'Build a team'], ['/docs/battles/find-a-match', 'Find a match'], ['/docs/battles/wagers', 'Wagers and escrow'], ['/docs/battles/rules', 'Battle rules'], ['/docs/battles/battle-record', 'On-chain battle record'], ['/docs/battles/wonder-trade', 'Wonder Trade'], ['/docs/battles/friends', 'Usernames and friends']] },
      { group: 'Launchpad', pages: [['/docs/launchpad/overview', 'Launch a coin'], ['/docs/launchpad/curve-and-fees', 'Curve and fees'], ['/docs/launchpad/card-reserve', 'Card reserve']] },
      { group: 'Safety and help', pages: [['/docs/safety/what-you-sign', 'What you sign'], ['/docs/safety/addresses', 'On-chain addresses'], ['/docs/safety/fees', 'Fees'], ['/docs/faq', 'FAQ'], ['/docs/troubleshooting', 'Troubleshooting']] },
    ],
  },
  {
    tab: 'Developers',
    groups: [
      { group: 'Build on it', pages: [['/docs/developers/architecture', 'Architecture'], ['/docs/developers/run-locally', 'Run locally'], ['/docs/developers/rest-api', 'REST API'], ['/docs/developers/socket-events', 'Socket events'], ['/docs/developers/testing', 'Tests and checks']] },
    ],
  },
] as const;

export const DOCS_PAGES = DOCS_NAV.flatMap((t) => t.groups.flatMap((g) => g.pages.map(([href, title]) => ({ href, title, group: g.group, tab: t.tab }))));
