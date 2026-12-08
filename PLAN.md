# Give & Get Cape Cod — Plan (v1)

**Tagline:** Usable things, passed along on Cape Cod.

A sister board to **Who Did You Help?** / Who Did I Help Cape Cod (`platinum00001/who-did-you-help`, going live at `https://healthandwellnessmaps.com/who-did-you-help/`). People log a giveaway there and earn points tied to donations for Root to Rise / Inspiration Is Everywhere in Falmouth. This board is where the item changes hands. Points stay a personal record. They are not a donation, and this site does not promise money.

Status: v1 static site, samples in the browser, schema written and not applied. Not live. GitHub Pages is not enabled. There is no `CNAME`.

## What v1 does

1. **Offers and requests.** An offer is free or a whole-dollar price from $1 to $5,000. A request says “I need this.” Fields: title, category, condition, Cape Cod town, optional pickup note, optional photo, and a private phone or email.
2. **Categories.** Furniture, clothing, kids and baby, kitchen, tools, sports (including golf clubs), electronics, books, and other.
3. **Towns.** The fifteen Cape towns, from Bourne to Provincetown. Barnstable includes Hyannis, Centerville, Osterville, and Cotuit as search aliases.
4. **Browse.** Filter by offer or request, category, and town. Search titles, notes, and town aliases.
5. **Matching.** Open offers and open requests in the same category are paired. Same town is listed first. Each card can point at its pair.
6. **Contact privacy.** The public card never shows a phone number or email. An ask sends a note plus the asker’s own contact. The lister approves or declines. Only then are the two contacts shown, and only in the private list on this device. This follows the spirit of Who Did You Help’s help requests: contact details are not public. Here the lister is the person who approves, because the listing is theirs.
7. **Deeds.** **Log this as a deed** opens Who Did You Help with `?deed=gave-items&town=…&key=…`, the same query shape as `?deed=golf-clubs&town=Falmouth`. Golf-club cards also offer `deed=golf-clubs`, which that site already accepts, and they link to [Clubs for Love](https://clubsforlove.com/).
8. **Safety.** Weapons, drugs, alcohol, medications, recalled items, and live animals are refused. The tone is recovery-friendly: no alcohol, including barware. Report hides a listing on this device. The database hides a listing after three reports from different devices, and an admin can hide one outright.
9. **Cross-links.** Health and Wellness Maps, Who Did You Help, Clubs for Love, and Root to Rise.

Photos stay in the browser in v1. There is no account, no analytics, and no Facebook posting.

## Look and tone

The palette, type, and spacing come from Who Did You Help: `theme/tokens.css` and `theme/themes.json` (Root to Rise moss `#2f5c40`, cream `#f4efe4`, gold focus `#f0c75e`, Fraunces and Figtree). `?theme=` works the same way, stored as `gag.theme`. Copy is warm and plain. A neighbor’s first name is enough. Meet in a public place.

## Data

With `js/config.js` empty, everything visible is samples plus this browser’s `localStorage` (`gag.board.v1`). `js/store.js` is the only door the page uses. When a URL and anon key are filled in, the same functions call the `gag` schema. Reads use `gag.listings_public` and `gag.possible_matches`. Writes go through security-definer functions. The browser never inserts into a table.

`supabase/schema.sql` follows the Who Did You Help model:

- Schema `gag` on the shared project. Not `public.gag_*`.
- Row level security enabled and forced on every table. Anon has no policies on listings or contact asks, and no table grants except `feed_signal` (a timestamp only).
- Public views are `security_invoker = false` and list explicit columns. `listings_public` does not select `contact_value`, `contact_method`, `owner_hash`, or `requester_value`.
- Writes are `SECURITY DEFINER` with `search_path` set to `pg_catalog, gag, public`.
- Idempotency keys, honeypot, and per-device daily caps (8 listings, 12 contact asks).
- `my_inbox` and `my_outgoing` return a contact value only when `status = 'approved'`, and only for the device hash that owns that side.
- Report plus auto-hide at 3 distinct devices. `admin_hide` checks `public.site_admins`.

Do not apply the SQL until James chooses to. This repo does not run it.

The daily cap is a hash of a token the browser invents. A script that mints a new token gets a new cap. That is the same residual risk Who Did You Help documents. Turnstile, or any server-checked challenge, would close it later.

## Deed type to add on Who Did You Help

Do this in `platinum00001/who-did-you-help`, not in this repo. The prefill link already matches how `js/app.js` there reads `deed`, `town`, and `key`.

Add this object to `content/deed-types.json`:

```json
{
  "id": "gave-items",
  "label": "Gave items",
  "defaultNote": "Gave a usable item a new home.",
  "peoplePer": 1,
  "blurb": "Giving something away, or filling a request on Give & Get Cape Cod, counts as one person helped.",
  "href": "https://healthandwellnessmaps.com/give-and-get/"
}
```

The `href` is the intended public folder. It is not turned on yet. Until that folder exists, the blurb can point at this repo instead.

In `supabase/schema.sql` on that repo:

- Add `'gave-items'` to the `wdyh_deeds_type` check.
- Add `'gave-items'` to the allowed list inside `wdyh.log_deed`.
- When the note is blank and the type is `gave-items`, store `Gave a usable item a new home.` The golf-clubs branch already does this for its own sentence.

Also add Give & Get to `content/sites.json` there, next to Clubs for Love, once the public URL is real. Run `node scripts/check-content.js --write` in that repo afterward.

Until that lands, **Log this as a deed** still opens the right URL. The chip will not light up, because `gave-items` is unknown. Golf-club listings on this board also offer **Or count it as golf clubs**, which selects the existing chip today.

One set of clubs, or one item given away, counts as one person helped. Pass the same `key` if a handoff might also be recorded through the database, so it is not counted twice. That is the same `key` query Who Did You Help already keeps as the idempotency key.

## Next steps

1. James reviews the board, the prohibited list, and the private-contact wording.
2. Add the `gave-items` deed type on Who Did You Help, as specified above. Do not turn on Facebook there for these deeds. Deeds on that site are not posted.
3. When he wants a shared board, run `supabase/schema.sql` in the shared project, expose `gag`, and fill `js/config.js` with the URL and the anon key only.
4. Serve the files from a subfolder of Health and Wellness Maps, the way Who Did You Help is synced. Do not add a `CNAME` here, and do not enable GitHub Pages from this repo unless he asks.
5. Later, if photos should leave the browser, use a private storage bucket and keep the public view free of file URLs that embed contact details. Not in v1.
6. Later, a server-checked challenge can back the device-token cap. Not required for the sample board.

## Rules

Nothing goes public to outside people, sponsors, or funders without James’s OK. The board does not list alcohol. It does not show a raw phone number or email on a card. It does not post to Facebook.
