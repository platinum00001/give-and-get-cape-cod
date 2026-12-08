# Give & Get Cape Cod

A free board where people on Cape Cod can offer usable items, for free or for a fair price, and ask for what they need. Offers and requests of the same kind of thing are matched. Phone numbers and email addresses stay off the public cards until the person who posted approves an ask.

Sister project of [Who Did You Help?](https://healthandwellnessmaps.com/who-did-you-help/) (repo `platinum00001/who-did-you-help`). Giving something away can be logged there as a deed. Points on that site are a personal record. They are not a donation and they do not raise money. The community beside both sites is Root to Rise / Inspiration Is Everywhere in Falmouth.

Not live yet. See [PLAN.md](PLAN.md).

## Run it locally

Open the folder with any static file server:

```bash
python3 -m http.server 8080
```

Then visit `http://127.0.0.1:8080/`. Paths are relative, so the same files work in a subfolder. There is no build step. `js/config.js` ships empty, so the page uses sample listings plus anything saved in this browser.

Try this:

1. Browse the board. Filter Offers or Requests, pick a town or a category, or search `bike` or `Hyannis`.
2. The strip **Might go together** pairs an offer with a request in the same category. The child’s bike in Barnstable is one of those pairs.
3. **Ask to contact** on the oak side table. Send a note and a phone or email. The card still does not show either one. Under **On this device**, approve the ask. The number appears only in that private list.
4. **Log this as a deed** opens Who Did You Help with `deed=gave-items` and the town filled in. A golf-club card also offers `deed=golf-clubs`, which that site already understands.
5. Add `?theme=harbour` (or `night` or `clubs`) to switch palettes. The default is Root to Rise.

`node scripts/check-content.js --check` confirms the JSON, the theme tokens, and that the public database view has no contact columns. `node scripts/self-check.js` runs the board in this folder: matching, the deed link, prohibited items, and the private contact flow.

## What lives where

- Sample listings are in `content/samples.json`. They are marked Sample.
- Listings you post, photos, and contact asks stay in this browser until a database is connected.
- A public card shows the title, category, condition, town, price or “I need this,” pickup notes, and an optional photo. It does not show a phone number or an email address.
- The private contact is revealed only after the lister approves, and only in the private list.
- Report hides a listing on this device. On the shared board, three reports from different devices hide it until an admin looks.
- There is no analytics and no Facebook posting.

## Edit copy and colors without hunting through the code

| Path | What it is |
|---|---|
| `content/*.json` | Categories, towns, samples, prohibited items, strings, sites |
| `js/content-data.js` | The same content, so the page opens without a fetch |
| `theme/themes.json` | Palette values, shared with Who Did You Help |
| `theme/tokens.css` | The CSS variables components actually use |
| `js/config.js` | Supabase URL and anon key. Both empty in this version |

After editing JSON, run:

```bash
node scripts/check-content.js --write
```

The check refuses a sample whose public text contains a phone number or email, and it refuses a public database view that selects a contact column.

## Supabase (shared project, schema `gag`)

Do not create tables in `public` with a `gag_` prefix. Do not run the SQL until you mean to. Nothing in this repo applies it.

1. Open the SQL editor and run `supabase/schema.sql`. It is safe to run again.
2. In Project Settings → API → Exposed schemas, add `gag`. Leave `public` and the other app schemas in the list.
3. Put the project URL and the anon key in `js/config.js`. Leave them empty and the site keeps using samples on this device.
4. Do not put the service-role key, or any other secret, in the repo.

Writes from the browser call functions (`submit_listing`, `request_contact`, `decide_contact`, `report_listing`, `set_listing_status`, `my_inbox`, `my_outgoing`). Those functions check lengths, refuse weapons, drugs, alcohol, medications, recalled items, and live animals, refuse phone numbers in public text, cap listings and contact asks per device per day, ignore a filled honeypot, and treat a repeated idempotency key as the same submission. The public can read `gag.listings_public` and `gag.possible_matches` only. Contact values are returned from `my_inbox` and `my_outgoing` only after approval, and only for that device token.

`admin_queue` and `admin_hide` require a user in the existing `public.site_admins` table. The queue does not include phone numbers or emails.

The daily cap follows a browser-made device token. A new token gets a new cap. A server-checked challenge such as Cloudflare Turnstile would close that hole. The database cannot.

## Log a giveaway as a deed

Who Did You Help already opens a prefilled log from `?deed=golf-clubs&town=Falmouth`. This site uses the same shape:

`https://healthandwellnessmaps.com/who-did-you-help/?deed=gave-items&town=Falmouth,%20MA&key=<uuid>`

`gave-items` is not in that repo yet. The chip will not select until it is added. Golf-club cards also link `deed=golf-clubs`, which works today. The addition to make, in `platinum00001/who-did-you-help` only, is described in [PLAN.md](PLAN.md). This repo does not edit that one.

## GitHub Pages

Not enabled from this repo. There is no `CNAME`. The intended public copy, once James wants it, is a subfolder of Health and Wellness Maps, the same way Who Did You Help is served at `https://healthandwellnessmaps.com/who-did-you-help/`. Paths inside this site are relative, so that move does not need a build.

## Fonts

Fraunces and Figtree are included under the SIL Open Font License, the same files Who Did You Help uses. See `fonts/OFL-Fraunces.txt` and `fonts/OFL-Figtree.txt`.
