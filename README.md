# Dynasty-Exchange
The Dynasty Exchange
A dynasty fantasy football "stock market" for any Sleeper league. Type in a league ID and the site pulls the league from Sleeper and prices every player and pick with KeepTradeCut values. It uses superflex values for superflex/2QB leagues and 1QB values otherwise.
You can share a league directly with a link: `https://your-site.vercel.app/?league=<league ID>`
What's in here
Path	What it does
`public/index.html`	The whole site: portfolio, market, trade analyzer, trade grades, rookie draft, future standings, League Wrapped
`public/static.json`	Hand-kept data: the 2027 rookie board and rookie points-per-game by pick slot
`api/ktc.js`	Reads KeepTradeCut's trade calculator page and returns trimmed values plus weekly history (cached 12 hours)
`api/players.js`	Sleeper's player file trimmed to QB/RB/WR/TE (cached 24 hours, since Sleeper asks apps to pull it at most once a day)
`api/stats.js`	Season stats from Sleeper (cached 6 hours)
`api/sleeper.js`	Backup route for league calls if the browser can't reach Sleeper directly. Only read-only league and draft paths are allowed
`server.js`	Runs the site on your own computer for testing
The browser calls Sleeper's league endpoints directly (rosters, users, traded picks, weekly scores, trades, drafts). Your server only handles KTC and the two large Sleeper files.
Deploy it (free, about 10 minutes)
Get the code on GitHub. Make a free account at github.com and create a new repository named `dynasty-exchange`. Choose "uploading an existing file," then drag in everything from this folder: `api`, `lib`, `public`, `package.json`, `vercel.json`, `server.js`, `README.md`. Commit.
Connect Vercel. At vercel.com, sign up with your GitHub account, choose Add New → Project and import `dynasty-exchange`. Leave every setting at its default and click Deploy.
Open it. Vercel gives you an address like `dynasty-exchange-xxxx.vercel.app`. Enter a league ID and you're in. You can rename the address under Project → Settings → Domains.
From then on, any change you commit to GitHub goes live automatically.
Try it on your computer first (optional)
You need Node.js 18 or newer from nodejs.org.
```
npm start
```
Then open http://localhost:3000.
Things to know
KeepTradeCut has no public API. The site reads the same page your browser loads and caches it for 12 hours, so KTC sees about two requests a day. Read KTC's terms of use before you share the site widely. If KTC ever blocks the server or changes its page, `/api/ktc` returns an error and the site says "KeepTradeCut values didn't load." The fix is in `api/ktc.js`.
Player matching between KTC and Sleeper uses name plus position, ignoring suffixes like Jr. and III. A player whose names differ between the two sites shows with a value of 0.
What still needs updating by hand:
`public/static.json` holds the rookie board (`rookies2027`) and the rookie points-per-game table. Update it each draft season.
The page projects the 2027–2029 seasons. Search `index.html` for `2027` when you roll it forward a year.
Each browser keeps its last 3 leagues for an hour before it pulls fresh data. Refresh data forces a new pull.
Trade grades cover this season and last season. Trades older than KTC's history window, about 6 months, show a "value at time of trade" of 0.
