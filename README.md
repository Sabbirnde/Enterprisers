# Enterprisers

A Bengali and English wholesale directory and admin dashboard built with HTML, CSS, JavaScript and a local Node.js server. SQLite stores the editable directory, settings, accounts, personal favourites and submissions. The logo, icons, illustrations and fonts are included.

## Start the site

Use Node.js 22.13 or newer with the built-in SQLite module. No package installation is required. From the project folder, run

```powershell
node server.mjs
```

Open the [public directory](http://127.0.0.1:3000/) or [admin dashboard](http://127.0.0.1:3000/admin). Some versions of Node print an experimental SQLite warning. If port 3000 is occupied, set `$env:PORT = '3001'` before starting the server and use the port printed in the terminal.

Opening `index.html` directly shows an offline sample. Use the local URL to see database changes, sign in or submit forms.

## Find shops and suppliers

Open [advanced search](http://127.0.0.1:3000/#search) or submit the homepage search. Try `Panjabi Dhaka`, a market name, or a phone number using Bengali or English digits. The district list uses the published market locations. Choosing a district updates the available areas and markets. Choosing a category updates available products. Use the phone and verification checkboxes to narrow results further. The URL includes the query and filters, so you can bookmark a search or return to it after opening a result.

Every published entry has a link such as [shop 25](http://127.0.0.1:3000/#shop/25). A location without a shop name uses the market or area name. Use **ভুল তথ্য জানান** to report an issue with that entry.

## Explore nearby suppliers

Open the [supplier map](http://127.0.0.1:3000/#map) or select **Map** from the top menu or bottom navigation. The [suppliers-only view](http://127.0.0.1:3000/#map?suppliers=1) focuses on shops and suppliers. Search results, market hubs, products and shop pages also link to the map.

- Pan or zoom the OpenStreetMap view. Numbered markers expand into smaller groups or a list of suppliers sharing a point. Select a single pin or a **Google Maps** link to open the saved destination in a new tab. When a direct link is missing, the directory uses a manually entered shop pin or a Google Maps search. **Details** opens the local shop page.
- Choose **Use my location** and allow location access, or move the map and choose **Search from map centre**. Adjust the radius from 1 to 50 km. The list sorts by straight-line distance. **Clear radius** removes the centre. Listings with no coordinates remain searchable outside radius mode.
- Green pins use listing coordinates. Blue pins mark approximate areas, sometimes a nearby market landmark. Distances to these points are estimates to the area. Confirm the address and the Google Maps destination with the supplier before visiting.
- The initial directory has 11 individual listing pins and 410 approximate area placements. The remaining 35 listings have no mapped point. All 102 entries classified as shops or suppliers have at least an area reference.
- The browser requests location only after a click. The site does not save device coordinates in the database, browser storage or URL. Map tile requests tell the tile provider which map area is visible. Google Maps receives the destination when opened. Location access needs a supported secure context such as localhost or HTTPS.

### Add or correct a pin

In the admin dashboard, edit a shop or market. Under **Map pin**, enter latitude and longitude in decimal degrees using Bengali or English digits. Save both fields together or clear both. A manual shop pin takes priority over coordinates in a Google Maps link. A market pin provides an approximate location for listings without their own point. Pin edits preserve the Google Maps link, so update that field separately when its destination is wrong.

### Map services and attribution

The interface bundles [Leaflet 1.9.4](https://leafletjs.com/) with its [license](assets/leaflet-license.txt). No API key or billing account is required locally. By default, online maps use © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), whose public tile service is best effort and subject to the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). For production or higher traffic, configure a tile provider via environment variables (the server automatically updates the `Content-Security-Policy` `img-src` allowlist to match `TILE_URL`):

```powershell
$env:TILE_URL = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
$env:TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
$env:TILE_SUBDOMAINS = 'abcd'
$env:TILE_MAX_ZOOM = '19'
node server.mjs
```

`TILE_URL` must be an `https://` URL without embedded credentials. `TILE_SUBDOMAINS` (defaults to `abc` when `{s}` is present) and `TILE_MAX_ZOOM` (defaults to `19`) are optional.

`js/market-locations.js` includes area reference coordinates and source IDs. OSM-derived entries are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The OSM subset uses named features and approximate way centres from [Geofabrik's Bangladesh extract](https://download.geofabrik.de/asia/bangladesh.html) dated 2017-01-01, supplemented by OSM references via [Mapcarta](https://mapcarta.com/). The prefixes `n` and `w` indicate nodes and ways. [GeoNames Bangladesh](https://download.geonames.org/export/dump/) entries are attributed by ID under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Coordinates were selected by place, rounded and matched to directory markets. Other area references are rounded estimates from coordinates already present in the directory. The site does not bulk-download tiles or resolve Google short links.

## Save favourite shops and products

Select the heart on a product, shop or search result. Open [Favourites](http://127.0.0.1:3000/#favourites) from the header or profile to see your newest saves first. Use [Shops and locations](http://127.0.0.1:3000/#favourites/shops) or [Products](http://127.0.0.1:3000/#favourites/products) to filter the list. Select a filled heart to remove an item.

- Guests save to the current browser. Anyone using that browser profile can see the guest list. Clearing site data removes it.
- Signed-in members have a private list in SQLite. To keep guest saves, sign in and select **Move to account** on the Favourites page. The site skips duplicates and removes the transferred items from guest storage after a successful save.
- An unpublished item disappears from the list until it is republished. Deleting a shop or product removes it from account favourites.

## Language and browsing history

Select **English** or **বাংলা** in the header of the directory or dashboard. Bengali is the initial language. The browser remembers the setting. English product labels come from the supplied guide. English spellings for shops and places are search aids. Original shop names remain visible on detail pages. Street addresses, notes, messages and newly entered text can remain in their original language. Switching the interface leaves the stored records unchanged.

Type in the homepage or directory search box for up to six suggestions. Use the up and down arrows and Enter, or select a suggestion with a tap or click. Escape closes the suggestions. Pressing Enter without a selection shows all matching results. On the search page the suggestions use the current filters.

The home and search pages show the last eight distinct products viewed in this browser. Opening a product moves it to the front. Choose **Clear list** to remove the history. Recent search selections have a separate clear control.

## Register and manage a supplier profile

1. Open [Supplier profile](http://127.0.0.1:3000/#supplier). Create a personal account or sign in with an existing member account. Each account can manage one shop. Admins use a separate personal account to apply.
2. To register a new shop, enter its name, phone number, market, address and products. You can include a Google Maps link, description and photo. Select **Submit for review**.
3. If the shop already appears in the directory, open its details and select **Manage this shop**. Explain your role and how the administrator can verify ownership. Use the registered shop's contact details for verification. Keep passwords and identity document numbers out of the form.
4. Return to **Profile → Supplier profile** to check progress. You can update or withdraw a request. If the administrator asks for changes, read the feedback, revise the details and submit again.
5. After approval, use the same page to edit your shop. Your current listing and photo remain unchanged during review. An administrator must approve each update. The site displays feedback in your account and sends no automatic email or SMS.

## Review supplier requests

Open [Supplier requests](http://127.0.0.1:3000/admin#suppliers) as an administrator. Check applicant details, the proposed listing, photo and any potential duplicates. Confirm an existing shop's ownership independently before granting access. The site does not verify control of a signup phone number or email address.

- Approving a new shop publishes it. Approving a claim links the existing listing without changing it. Neither action awards a verified badge.
- To request corrections, select **Request changes** and give feedback the applicant can read. Superseded or withdrawn submissions cannot be approved.
- Approving edits keeps the shop's publication setting. Changing the name, phone, address, market or map link clears the verification date. Moving the shop or changing the map link clears the previous coordinates.
- **Revoke access** removes the account's management permissions and pending proposal while keeping the shop in the directory. Deleting the shop also removes the associated profile.

## Create the first administrator

1. Open [the admin page](http://127.0.0.1:3000/admin).
2. In the project folder, open `.data/admin-setup.txt` and copy its one-time code. Keep it private.
3. Paste the code into the setup form. Enter your name, an unused email address or Bangladeshi mobile number, and a password of at least eight characters.
4. Save the account. The dashboard opens and the server removes the setup file.

Public sign-ups create member accounts. To give an existing member admin access, create the first administrator with a different contact, then edit the member under **ব্যবহারকারী**. Admins can manage every account and submission.

## Manage the directory

| Section | Available actions |
| --- | --- |
| ড্যাশবোর্ড | Review totals, category counts, recent shops and pending items. Use the refresh button for new submissions. |
| ক্যাটাগরি | Create, rename, publish, hide or remove product categories. |
| পণ্য | Assign a category, add a description and search aliases, and feature a product in popular searches. |
| মার্কেট | Add markets, cities, addresses, tags, search aliases and associated products. |
| দোকান | Select a market and one or more products. Add the shop name, address, phone number, Google Maps link, notes and last verification date. |
| তথ্যের মান | Find missing phone numbers, addresses and map links. Compare flagged destinations, edit listings and export results. |
| ব্যবহারকারী | Edit names, change roles, suspend or reactivate accounts. A change to another account signs it out. |
| সরবরাহকারীর আবেদন | Approve new shops, review ownership requests and profile changes, return feedback or revoke access. |
| কমিউনিটির আবেদন | Review details, record private notes and approve or reject an application. |
| যোগাযোগের বার্তা | Read enquiries, record notes and mark messages read or resolved. |
| সাইট সেটিংস | Update the site name, homepage text, contact information and donation number. Clear the donation number to hide the support section. |

Create a category and product before adding a shop. Each shop needs a market. Hiding a category also hides its products. Public listings require a published market and at least one visible product. Use the publication controls to hide records without losing their relationships. Before deleting a category, product or market, reassign dependent products or shops.

The dashboard counts all records. Public statistics count visible records. Refresh an open public page to retrieve the latest changes. Embedded maps use OpenStreetMap. External supplier destinations open in Google Maps.

## Shop and product photos

1. Open [Shops and sources](http://127.0.0.1:3000/admin#shops) or [Products](http://127.0.0.1:3000/admin#products) as an administrator. Create a listing or select an existing name.
2. Choose **ছবি বেছে নিন / Choose photo** and select a JPG, PNG or WebP image up to 8 MB and 32 megapixels. Each listing can have one photo.
3. Review the preview and choose **Save**. Use **Replace photo** or **Remove** to change an existing photo. **Undo changes** restores the saved photo in the editor. **Cancel** discards the entire edit.

Visitors see thumbnails in search results, favourites and directory lists. Select the photo on the shop or product page for a larger view. Photos follow the listing's publication status. The examples in the photo screenshots use test images from a temporary directory.

The editor preserves the aspect ratio, fits the image within 960 × 960 pixels and places transparency on a white background. The server checks the dimensions and pixel data and writes a PNG and a thumbnail up to 192 pixels across or tall. The SQLite backup includes both sizes. Original files and their metadata are discarded. Deleting a listing removes its photo.

## Review data quality

Open [Data quality](http://127.0.0.1:3000/admin#quality) after signing in as an administrator. The four cards count listings with missing phone numbers, missing listing addresses, missing map links and map links to review. A listing can contribute to several cards. **Needs review** counts each affected listing once.

1. Choose a card or issue type. Use **Shops and suppliers only** to focus on supplier contacts, since broader markets and regions may have no phone number. Published and hidden views are also available. Search by name, district, product, phone or exact ID such as `#১৯৫`.
2. For a shared map, expand **Other listings using this map** to compare the records. Open **View on Maps** and **Search address** to compare the pin with the listed location.
3. Choose **Edit** to correct a field. Saving reruns the checks and keeps the current filters. A shared map warning clears when its conflicting destination is corrected.
4. **Export CSV** downloads all matching rows across all pages. Import the phone column as text to keep leading zeroes.

The phone check accepts either the primary or alternate number. The address check uses the listing's own address. A generated map search is a fallback when a direct link is missing. The map checks inspect link format, embedded coordinates, destinations shared across markets or districts and conflicts identified in the imported guide. Shops in the same building can share a pin. A link can look valid and still point to the wrong place. The dashboard does not resolve short links, contact suppliers or automatically edit records.

## Review duplicate listings

Open [Duplicate review](http://127.0.0.1:3000/admin#duplicates) from the dashboard. Both published and hidden shops are included. Search pairs by name, phone, area, product or listing ID. Select a count to filter the results. The **Possible duplicate** filter in **Shops and sources** shows individual listings awaiting review.

- The comparison uses normalized names, English directory spellings, Bengali and English digits, local and international phone formats, alternate phones, markets, addresses, products and Google Maps destinations. Minor spelling differences require additional evidence. Shared map links alone do not trigger a warning.
- **Likely matches** and **Possible matches** are suggestions for manual review. The **Shared buildings** view separates repeated building listings for different products without matching phone numbers. Counts refer to pairs, so one listing can appear in several comparisons.
- Compare both records, open their maps or edit either listing. Use **Mark as distinct** to set aside a legitimate pair. **Marked distinct** lets you reopen it later. Decisions are shared by admins and stored in SQLite. Changes to identifying fields or product links clear the related decisions. Editing publication status, notes or verification dates preserves them.
- During shop creation and editing, the editor checks the draft against the loaded directory. Review possible matches before confirming a save. The server recalculates matches when the dashboard reloads. The directory never automatically deletes, hides or merges matched records.

## Verify a supplier

In [দোকান ও উৎস](http://127.0.0.1:3000/admin#shops), open a named supplier after confirming its identity, location and contact details. Check **যাচাইকৃত সরবরাহকারীর ব্যাজ দেখান**, confirm the date and save. The date defaults to today in Bangladesh and cannot be in the future. Clearing the checkbox and saving revokes the badge. Use the **যাচাইকৃত** and **যাচাই বাকি** filters to review records. The imported listings start without verification dates.

## Storage and scope

- The first migration preserves existing accounts and form submissions, and imports nine categories, 149 products, 115 location groups and 456 sourcing entries from the supplied Bangladesh Wholesale Directory. Entries may describe regions, suppliers or markets. The addresses, map destinations and phone numbers have not been independently verified. The support phone is used as the helpline. The donation number is separate.
- The local database is `.data/enterprisers.sqlite` (configured in WAL mode for concurrent reads and writes). Use `npm run backup` for a live snapshot, or stop the server before copying the `.sqlite` file manually. Keep the entire `.data` folder private. The source archive excludes it.
- Sessions last up to one day and are stored hashed in SQLite so they persist across server restarts. Passwords use salted scrypt hashes. Browser storage holds the selected language, guest favourites, product and search history, and checklist progress.
- Review actions update local records. They do not send email or SMS, create memberships or publish private submissions. By default, the server listens on `127.0.0.1` for local use; use the hosting configs in `deploy/` to run behind HTTPS.

## Production hosting and automated backups

Starter configurations live in [`deploy/`](deploy/):

- **Reverse proxy / HTTPS**: [`deploy/Caddyfile`](deploy/Caddyfile) (recommended, automatic Let's Encrypt TLS) or [`deploy/nginx.conf`](deploy/nginx.conf). Both proxy to `127.0.0.1:3000`, allow 15 MB request bodies for 8 MB photo uploads, and forward `X-Forwarded-Proto`.
- **Environment variables**: Copy [`deploy/.env.example`](deploy/.env.example) and set `PUBLIC_URL=https://your-domain`, `TRUST_PROXY=1`, `ENTERPRISERS_DATA`, and optional `TILE_*` / `BACKUP_*` values. When HTTPS is active, the server automatically marks session cookies `Secure` and sends `Strict-Transport-Security`.
- **Health check & graceful shutdown**: `GET /api/health` verifies database connectivity and returns `{ "ok": true }`. `SIGTERM` / `SIGINT` close active HTTP connections and flush SQLite cleanly.
- **Systemd (Linux VPS)**: Install [`deploy/enterprisers.service`](deploy/enterprisers.service) plus [`deploy/enterprisers-backup.service`](deploy/enterprisers-backup.service) and [`deploy/enterprisers-backup.timer`](deploy/enterprisers-backup.timer) for hardened hosting and daily automated backups.
- **Docker**: Build and run with [`deploy/Dockerfile`](deploy/Dockerfile) and [`deploy/compose.yaml`](deploy/compose.yaml) (persists `/data`, enables health checks and 24-hour backups).

### Manual or scheduled SQLite backups

Run an online, integrity-checked snapshot at any time (safe while the server is running, using SQLite `VACUUM INTO`):

```powershell
npm run backup
```

Snapshots are saved under `.data/backups/` (or `BACKUP_DIR`) and older backups beyond `BACKUP_KEEP` (default `14`) are pruned automatically. Copy off-host backups to encrypted storage separately. Set `BACKUP_INTERVAL_HOURS=24` to run backups on a timer inside `server.mjs` instead of using cron, Windows Task Scheduler, or systemd timers.

## Development

Run all tests from the project folder. They use isolated databases.

```powershell
node --test test/admin.test.mjs test/site.test.mjs
```

- `js/supplier-geo.js` handles map coordinates, distance and Google Maps destinations. `js/nearby.js` handles the embedded maps and nearby results.
- `js/quality.js` checks live listing fields and map destinations. `js/admin-quality.js` handles filtering, comparisons and CSV export for administrators.
- `js/duplicates.js` contains the matching rules shared by the server and shop editor. `js/admin-duplicates.js` renders the review list and warnings.
- `js/supplier.js` manages registration and supplier edits. `js/admin-suppliers.js` renders the review form.
- `js/admin-photos.js` handles file selection and preview. `images.mjs` prepares the display image and thumbnail.
- `server.mjs` serves pages and authenticates API requests.
- `database.mjs` defines migrations, validation, public visibility and admin operations.
- `admin.html`, `js/admin.js`, `js/admin-forms.js` and `css/admin.css` implement the dashboard.
- `index.html` and the remaining JS and CSS files implement the directory. `js/data.js` supplies the offline preview, first-run data and static guidance.
- `js/favourites.js` manages guest storage, account saves and the personal list. The authenticated `/api/favourites` endpoint reads and updates the current user's list.
- `js/browse.js` handles autocomplete and recently viewed products. `js/language.js`, `js/admin-en.js` and `js/catalog-en.js` contain the interface translations and English lookup labels. Update the matching name in `js/catalog-en.js` when changing an imported Bengali name.
- `assets/fonts/LICENSE.txt` contains the supplied font notices.
- `preview/` includes desktop and mobile screenshots of the homepage, advanced search, shop details, favourites, interactive maps, the photo editor, supplier registration and review, the data quality report and dashboard.

## Source data

The original guide.json includes 138 pages and a 156-row printed index. Admins can download it from site settings. The import uses the 456 structured entries for listings, grouped by district and area. Blank place names fall back to the available area or district. Product categories are inferred. Source metadata is preserved with each listing. The original download is a snapshot and does not change when records are edited. Existing databases are not automatically overwritten on startup.
