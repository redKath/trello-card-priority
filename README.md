# Card Priority (Trello Power-Up)

A small, free, self-hosted Trello Power-Up that adds **Sort by priority** to every list, reading Trello's own `High`, `Medium`, and `Low` labels.

- **Set priority:** add the `High`, `Medium`, or `Low` Trello label to a card (`L` shortcut).
- **Card-front text:** click any label pill on a card front once so Trello shows label text (`High`, `Medium`, `Low`) across the board.
- **Filter by priority:** use Trello's built-in **Filter → Labels** (`F` shortcut) to keep manual card order intact.
- **Sort by priority:** in each list's sort menu, sorts `High`, then `Medium`, then `Low`, then unlabeled cards. Cards with the same priority keep their current order. If a card has multiple priority labels, the highest one wins.

## Board setup

Create three labels on the board:

| Label name | Suggested color |
|---|---|
| `High` | Red |
| `Medium` | Orange |
| `Low` | Green |

Label matching is case-insensitive and ignores leading or trailing spaces.

## Filter by priority

Use Trello's board filter: **Filter → Labels** (`F`). Trello defaults to **Any match**, so ticking multiple labels shows cards matching any of them.

| Show | Tick |
|---|---|
| High only | `High` |
| Medium or higher | `High` + `Medium` |
| Any priority | `High` + `Medium` + `Low` |

## Privacy

- Asks for zero account access, zero authorization, and zero API keys.
- Static files only, with no server and no database.
- Reads only the card labels already loaded in the list when you run **Sort by priority**.

## Deploy

1. Fork or clone this repo.
2. Host the files over HTTPS (for example GitHub Pages: **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, folder `/ (root)`).
3. Note the hosted URL, for example `https://your-user.github.io/trello-card-priority/`. Keep the trailing slash.

## Register in Trello

1. Open the Power-Up admin portal: https://trello.com/power-ups/admin. You need Workspace admin rights.
2. Create a new Power-Up, pick the Workspace, and set the **iframe connector URL** to your hosted URL.
3. In the **Capabilities** tab, turn on **List sorters** only.
4. On a board in that Workspace: **Power-Ups → Custom →** add it.

## Customize

Edit the `PRIORITIES` array at the top of `client.js` (highest priority first) to match your board's label names.

## Run the tests

```
node --test
```

## Ownership and handover

- Priorities live in standard Trello labels, so they stay on the cards even if the Power-Up is disabled, removed, or the board moves to another Workspace.
- A custom Power-Up appears only on boards in the Workspace it is registered to. To hand over administration, add the new owner as a collaborator in the admin portal.

## License

MIT
