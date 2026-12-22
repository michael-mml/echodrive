# EchoDrive

An open-source, browser-based music player for audio files stored in your own Google Drive. EchoDrive creates a private `EchoDrive Music` folder, plays tracks from that folder, and builds a lightweight radio queue from your own collection.

## Run locally

1. Create a Google Cloud project, enable the Google Drive API, and configure the OAuth consent screen.
2. Create an OAuth 2.0 **Web application** client ID. Add the local origin you will use to its authorized JavaScript origins (for example, `http://localhost:8000`).
3. Put that client ID in `config.js` as the `googleClientId` value.
4. Serve this directory over localhost; for example, run `python3 -m http.server 8000` here and open `http://localhost:8000`.
5. Connect Drive and add audio files. EchoDrive uploads them to its app folder in Drive.

Do not open `index.html` as a `file://` URL; Google OAuth requires a web origin. For public distribution, configure and verify the OAuth consent screen as required by Google for the Drive scope and your audience.

## Deploy free with GitHub Pages

In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**. The included workflow then publishes the static app whenever changes are pushed to `master`. After the first successful workflow run, the site will be available at `https://<owner>.github.io/<repository>/`.

Set `googleClientId` in `config.js` to a Google OAuth 2.0 web client ID, enable the Drive API in its Google Cloud project, and add the site's origin (for example, `https://<owner>.github.io`) to **Authorized JavaScript origins**. The client ID is public browser configuration; never publish a client secret.

### Configure Google Drive sign-in

For the hosted EchoDrive site:

1. In Google Cloud Console, select the project that will own the OAuth client (or create one).
2. Under **APIs & Services → Library**, enable **Google Drive API**.
3. Configure the **OAuth consent screen** for your intended audience. If the app is in testing mode, add each account that will sign in as a test user.
4. Under **APIs & Services → Credentials**, create an **OAuth client ID** of type **Web application**.
5. Add `https://michael-mml.github.io` to **Authorized JavaScript origins**. Do not add a path such as `/echodrive/` to this origin.
6. Copy the client ID (ending in `.apps.googleusercontent.com`) into `config.js`:

   ```js
   window.APP_CONFIG = {
     googleClientId: "YOUR_WEB_CLIENT_ID.apps.googleusercontent.com"
   };
   ```

7. Commit and push the updated `config.js` to `master`, wait for the Pages deployment to succeed, then reload the site and connect Drive.

The client ID is intentionally public in this browser app. Do not put an OAuth client secret in `config.js` or GitHub Pages. EchoDrive uses the Google Identity Services token model and the `drive.file` scope, so a client ID alone is not sufficient: the Drive API, consent screen, authorized origin, and (while testing) test-user access must also be set up. If the app displays a missing-client message, the deployed `config.js` still has no client ID. If Google shows `origin_mismatch`, check the exact authorized JavaScript origin; for `http://localhost:8000`, add that exact local origin as well.

## Privacy and permissions

EchoDrive requests only the Google Drive `drive.file` scope. It creates and uses its own folder and does not request access to the user's entire Drive. The access token is kept in memory and must be renewed after reloading the page. Audio is fetched to the browser for playback; this first version downloads a whole track into browser memory rather than streaming byte ranges.

The app has no server and makes no copy of the music library outside Google Drive. The Google OAuth client ID is public client configuration, not a secret. Never put a client secret in this browser app.

## Radio

Choose a seed track in Radio or use **Start radio** beside a library track. The queue ranks tracks using the artist and comma-separated genre metadata, likes, and recent play history. A filename formatted as `Artist - Title.ext` seeds artist and title automatically; optional upload tags can set an artist and genres for a batch. Dislikes are excluded from future queues. This is a personal recommendation queue, not a licensed or catalog-wide broadcast service.

## Development

Run tests with `npm test`. There are no runtime package dependencies; the app uses the browser APIs and Google's Identity Services.
