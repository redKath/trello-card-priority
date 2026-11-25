# Card Priority (Trello Power-Up)

A small, free, self-hosted Trello Power-Up. Set a priority on any card, see it on the card front as readable colored text, and sort a list by priority.

- **Priority button** on the back of each card: pick High, Medium, Low, or Clear priority.
- **Card-front badge:** shows the priority label in its color, for example "High" in red. Nothing shows when no priority is set.
- **Card-back badge:** shows "Priority: High" or "Priority: Not set". Click it to change the priority.
- **Sort by priority** in each list's sort menu: High, then Medium, then Low, then cards with no priority. Cards with the same priority keep their current order.

## Privacy

- It asks for no Trello account access and never shows an authorization popup.
- It has no server and no database. It is only static files.
- Priorities are stored in Trello's own Power-Up storage on each card.

## Deploy

1. Fork or clone this repo.
2. In the repo on GitHub: **Settings → Pages → Build and deployment**. Pick **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. Wait a minute, then note the Pages URL, for example `https://your-user.github.io/trello-card-priority/`. Keep the trailing slash.

## Register in Trello

1. Open the Power-Up admin portal: https://trello.com/power-ups/admin. You need Workspace admin rights.
2. Create a new Power-Up, pick the Workspace, and set the **iframe connector URL** to your Pages URL.
3. In the **Capabilities** tab, turn on: Card buttons, Card badges, Card detail badges, List sorters.
4. On a board in that Workspace: **Power-Ups → Custom →** add it.

## Customize

Edit the `PRIORITIES` array at the top of `client.js`. You can change labels, colors, and ranks at any time.

Do not change a `key` after the team starts using it. Cards store the key, so cards with a renamed key show as "Not set".

## Test the sort logic

```
node --test
```

## Ownership and handover

- Priority data is saved on the cards. It stays with the board if the board changes owner or admin.
- A custom Power-Up works only on boards in the Workspace it is registered to. If a board moves to another Workspace, the Power-Up does not show there.
- Data is tied to the Power-Up's ID. Do not delete and re-register the Power-Up, because a new registration gets a new ID and old priorities stop showing. To hand over, add the new owner as a collaborator in the admin portal.
- If the hosting repo is deleted, the Power-Up stops loading. The data stays on the cards but is hidden. For long-term use, host it under an organization account or transfer the repo.

## License

MIT
