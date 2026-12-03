# Nelson Court meal-plan bot

Reads the Nelson Court menu from Ohio University's dining website (ohio.edu/food/menus),
pulls each item's nutrition label and builds a breakfast / lunch / dinner plan for a
**maingain**: about 200 kcal over maintenance, roughly 0.9 g of protein per lb of body weight,
plenty of fiber and veg, and limits on sodium, saturated fat, added sugar, fried food and processed meat.

It needs only Python 3, with no extra packages to install.

## First time

```
python nelson_bot.py --setup
```
It asks for your weight, height, age, activity level, allergens and foods to avoid, and which meals you
eat at Nelson. These go into `profile.json`, which you can also edit by hand.

## Every day

```
python nelson_bot.py                    # today's plan
python nelson_bot.py --date 2026-11-10  # another day
python nelson_bot.py --meals lunch,dinner
```
The plan prints to the screen and is saved to `plans/<date>.md`.

## Daily update, website and widget (runs on GitHub)

A GitHub Actions workflow (`.github/workflows/daily-plan.yml`) runs the bot at about 6:15 AM Eastern, with
retries at about 8:15 and 11:15 AM in case OU's menu site is down or GitHub skips a scheduled run
(GitHub doesn't guarantee scheduled runs; if a day is still missing, use Run workflow, below). It publishes the plan to `docs/`, which GitHub Pages
serves as a phone-friendly website. It also writes `docs/widget.json`, a short summary for the Android
home-screen widget (see `WIDGET.md`). No computer has to be on.

- Your body stats are not in this repository. The workflow reads them from a repository secret
  named `NELSON_PROFILE` (the contents of your local `profile.json`).
- The published plans leave out your weight, height and age.
- If Nelson is closed or OU's site returns no usable menu, nothing is published that day, and the
  website shows an "Older plan" warning above the last plan.
- To run it by hand: the repository's Actions tab > Daily meal plan > Run workflow. Tick "Rebuild" to replace a plan that is already published.

### Reliable daily start (cron-job.org)

GitHub's own schedule often runs hours late or not at all. A free outside scheduler,
cron-job.org, starts the same workflow through GitHub's API instead. Nothing here uses Claude,
so it keeps working without a Claude account. The GitHub schedule stays as a backup; a run
that finds today's plan already published does nothing.

1. **Make a token that can only start this workflow.** GitHub > Settings > Developer settings >
   Personal access tokens > Fine-grained tokens > Generate new token.
   - Name: `meal-plan cron`. Expiration: the longest offered (or "No expiration"); put a
     reminder in your calendar to renew it a week before it runs out.
   - Repository access: Only select repositories > `nelson-meal-bot`.
   - Permissions > Repository permissions > **Actions: Read and write**. Leave everything else as is.
   - Generate it and copy the token (it starts with `github_pat_`). GitHub shows it only once.
2. **Make the cron job.** Sign up at cron-job.org, then Create cronjob:
   - URL: `https://api.github.com/repos/na1henh/nelson-meal-bot/actions/workflows/daily-plan.yml/dispatches`
   - Schedule: Custom, every day at **6:10** and **11:10** (two times in the hour/minute fields,
     or two jobs). Time zone: **America/New_York**.
   - Advanced > Request method: **POST**.
   - Advanced > Headers:
     - `Accept`: `application/vnd.github+json`
     - `Authorization`: `Bearer github_pat_...` (your token)
     - `X-GitHub-Api-Version`: `2022-11-28`
     - `Content-Type`: `application/json`
   - Advanced > Request body: `{"ref":"main"}`
   - Save, then press **Test run**. It should answer `204 No Content`, and a new run appears
     under the repository's Actions tab within a few seconds.
   - Turn on cron-job.org's email on failure, so an expired token doesn't go unnoticed.
3. If the test answers 401 or 403, the token is wrong, expired, or lacks Actions: Read and write.
   404 means the URL has a typo or the token can't see this repository.

## Install it as an app (Android)

Open the website in Chrome, then menu (three dots) > **Install app** (or **Add to Home screen** >
Install). It opens full screen from its own icon and shows the last plan when you're offline.
Ticks, check-ins and weigh-ins carry over, because the app shares the site's storage in Chrome.
If an ad or DNS blocker (e.g. NextDNS) is on, allow `na1henh.github.io` there.

## Tracking on the website (Today, Progress, Week)

- **Today:** a quick check-in (lifting today? session length, morning weight, steps if far from 10k).
  The day's calorie target adjusts: resting burn x 1.45 for a day with about 10k steps and no lifting,
  plus about 5 kcal per minute of lifting, plus or minus about 0.04 kcal per step away from 10k, plus
  the surplus. Protein stays the same. Tick foods as you eat them and log anything off the plan.
- **Progress:** weight chart with the 7-day average and the target range (0.25-0.35% of body weight
  per week from your first weigh-in), where you should weigh now and in 12 weeks, a rough muscle
  estimate (0.25-0.5% of body weight per month for an advanced natural lifter, a coaching rule of
  thumb), waist log, and the last 14 days of eating.
- **Week:** weekly report with averages vs targets, days on target, lift days, weight change vs the
  previous week, fiber and sodium, most-eaten foods and takeaways. "Copy this report" copies it.
- Everything you enter is stored only in that phone's browser. Use "Save backup file" on the
  Progress tab now and then; "Restore from file" brings it back.

## Weigh-ins (calories tune themselves)

The calorie formula is only a starting guess, often off by a few hundred calories for lifters. Weigh
yourself each morning (after the bathroom, before eating) and log it on your computer (the GitHub
version does not track weigh-ins yet):

```
python nelson_bot.py --weigh 165.0
python nelson_bot.py --trend
```

The first two weeks are ignored because water and glycogen add noise. After that, the bot compares this week's
7-day average with last week's every 2 weeks and adjusts calories toward a gain of 0.25-0.35% of body
weight per week:
- too fast: -100 to -150 kcal
- too slow: +100 kcal
- losing weight: +200 kcal

**On GitHub:** the workflow can't see your weigh-ins, so the automatic adjustment above only runs on
your computer. To change calories for the GitHub version, edit `tuning.json` in the repository
(GitHub website > the file > pencil icon): `kcal_adjust` is added to the daily target from the next
plan on (e.g. `250`, or `0` to undo). It holds no body stats, so it is safe in a public repository;
keep weights out of its `reason` text, which shows on the website.

The research behind every target is summarized in a report kept on the owner's computer (not in this repository).

## Why it can be slow, and how to make it fast

The OU menu site is slow and unreliable: one page can take anywhere from 10 seconds to more than
4 minutes, and sometimes it comes back empty. The bot handles this in three ways:

- **Cache.** Menus and nutrition labels are saved in `.cache/`. Most Nelson items repeat from day to
  day, so once they're cached a plan builds in a few seconds.
- **Time limit.** A normal run never spends more than 110 s on downloads (`--time-limit` changes this).
  It builds the best plan it can from whatever arrived in that time.
- **Prefetch.** `python nelson_bot.py --prefetch 2` slowly downloads today's and tomorrow's menus
  and labels with no time limit. Run it the night before, or schedule it, and your morning run takes
  seconds.

## Tweaks in profile.json

| key | meaning |
|---|---|
| `surplus_kcal` | calories over maintenance (default 250; the research supports 200 to 300 for trained lifters) |
| `gain_pct_low` / `gain_pct_high` | target weekly gain as % of body weight (0.25 to 0.35) |
| `produce_target_g` | fruit and vegetable grams per day (default 600) |
| `dessert_max_kcal` | largest dessert the plan will pick (default 300) |
| `protein_g_per_lb` | protein target per lb of body weight |
| `meal_split` | share of the day's calories for each meal |
| `avoid_allergens` | allergen codes from the menu: P TN SH F M E S SS |
| `avoid_keywords` | words to avoid in item names, e.g. `["pork", "mushroom"]` |
| `vegetarian` / `vegan` | uses the menu's VT / VN tags |
| `location` / `locations_by_weekday` | which dining hall to plan for, using OU's names from ohio.edu/food/menus. Default is `NELSON COURT`. A weekday can name one hall for the whole day or one per meal: Tuesday lunch is set to `THE DISTRICT ON WEST GREEN` (the hall in Boyd), with dinner at Nelson. `--location "..."` overrides every meal for one run |
| `favorites` | words for foods you like (e.g. `"chicken"`, `"penne"`, `"pizza"`): favored, can appear at both lunch and dinner, and up to 3 portions of a favorite protein |
| `allow_dessert` / `desserts_per_day` | adds one full dessert to your last meal of the day |
| `require_meat` | every meal gets a meat or fish main: chicken, beef, turkey, pork, steak, fish and so on (default on) |
| `no_meat_substitutes` | leaves out tofu, Tofurky, veggie/bean/garden burgers, vegan "chicken"/sausage/nuggets, and vegetarian dishes acting as the main protein; vegetarian sides (veggie pizza, bean soup, quinoa) stay (default on) |
| `plate_stations` | stations that serve a plate (an entree with its vegetable side) instead of separate items, with a pattern for what you can take there on its own. Kalamata Leaf is built in: noodles, sauces, pizza, soup and breadsticks on their own; anything else is an entree, and its vegetables are only planned on the same plate. Example: `{"Noodled": "noodles\\b\|sauce\\b"}` |

Each meal gets at most one item from a food family (carrots, greens, broccoli, pasta, bread, pizza,
chicken, beef and so on), so no carrot sticks + matchstick carrots or ziti + penne. A family already
planned at lunch is avoided at dinner when another option fits the targets about as well.

Salad greens (lettuce, romaine, spinach, arugula, salad blends) are capped at about 4 oz per meal,
so the vegetable target is met mostly with cooked vegetables.

Nutrition numbers are Culinary Services' approximations, and menus can change without notice.
