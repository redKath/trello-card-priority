# Card Priority (Trello Power-Up)

A small, free, self-hosted Trello Power-Up. Set a priority on any card, see it on the card front as readable colored text, sort a list by priority, and filter the board by priority.

- **Priority button** on the back of each card: pick High, Medium, Low, or Clear priority.
- **Card-front badge:** shows the priority label in its color, for example "High" in red. Nothing shows when no priority is set.
- **Card-back badge:** shows "Priority: High" or "Priority: Not set". Click it to change the priority.
- **Sort by priority** in each list's sort menu: High, then Medium, then Low, then cards with no priority. Cards with the same priority keep their current order.
- **Priority labels for filtering:** setting a priority also adds a matching board label (`Priority: High`, `Priority: Medium`, `Priority: Low`). Changing or clearing the priority swaps or removes it. Other labels are never touched.

## Filter by priority

Use Trello's own board filter: **Filter → Labels**.

| Show | Tick |
|---|---|
| High only | `Priority: High` |
| Medium or higher | `Priority: High` + `Priority: Medium` |
| Any priority | all three |

Labels are only added after the one-time authorization below. Without it, priorities still save, but no label is added, so the filter cannot find the card. The priority picker shows **Enable label filter…** until you authorize.

## Privacy

- Each user authorizes it once with read/write access. It uses that access only to add and remove its own `Priority:` labels.
- It has no server and no database. It is only static files.
- Priorities are stored in Trello's own Power-Up storage on each card. The labels mirror that value. A label removed by hand comes back the next time someone sets that card's priority.

## Deploy

1. Fork or clone this repo.
2. In the repo on GitHub: **Settings → Pages → Build and deployment**. Pick **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. Wait a minute, then note the Pages URL, for example `https://your-user.github.io/trello-card-priority/`. Keep the trailing slash.

## Register in Trello

1. Open the Power-Up admin portal: https://trello.com/power-ups/admin. You need Workspace admin rights.
2. Create a new Power-Up, pick the Workspace, and set the **iframe connector URL** to your Pages URL.
3. In the **API key** tab, generate a key. Add your hosting origin (for example `https://your-user.github.io`) to **Allowed origins**.
4. Paste the key into `APP_KEY` in `config.js` and redeploy.
5. In the **Capabilities** tab, turn on: Card buttons, Card badges, Card detail badges, List sorters, Authorization status, Show authorization.
6. On a board in that Workspace: **Power-Ups → Custom →** add it, then authorize it from the Power-Up menu or the priority picker.

## Customize

Edit the `PRIORITIES` array at the top of `client.js`. You can change labels, colors, and ranks at any time.

Do not change a `key` after the team starts using it. Cards store the key, so cards with a renamed key show as "Not set".

## Run the tests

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
