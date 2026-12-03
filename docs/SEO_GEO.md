# Advent Friends SEO and GEO implementation

Updated: 2026-12-04 (Asia/Shanghai)

## Before this change

Read-only production fetches on 2026-12-04 showed that `/` and `/pricing` returned HTTP 200 but their initial HTML had no H1. `/how-it-works/`, `/faq/`, `/about/` and `/llms.txt` returned 404. The sitemap listed only the home, pricing and privacy URLs. These checks describe the fetched HTML and HTTP responses; they do not describe search index status.

## Page and search-intent map

| URL | Main visitor question | Page purpose |
| --- | --- | --- |
| `/` | Can I make a free Christmas advent calendar with friends? | Explain the product and offer calendar creation |
| `/how-it-works/` | How do friends fill and open the calendar? | Explain the four steps and date/privacy rules |
| `/faq/` | Is it free, private, and account-free? | Answer practical setup and privacy questions |
| `/pricing` | What is free, what costs extra, and can I buy it now? | Show the full planned price list and clearly state sales are closed |
| `/about/` | What is Advent Friends? | Establish the product name, domain, category and official links |
| `/privacy` | What data is stored and who can read it? | Keep the privacy notice at its canonical public URL |

These topics are based on product behavior and the questions the product must answer. Search volume, rankings and demand have not been measured.

## Implemented

- Added crawlable initial HTML on the home page and pricing route. The existing JavaScript calendar and pricing experience still replaces the initial content when it loads.
- Added static, internally linked How it works, FAQ and About pages. The FAQ schema matches the visible questions and answers.
- Added one shared brand, website and web-application identity graph on the home page. Supporting page schema refers to the same stable entity IDs; no unverified company, founder, award or location claims were added.
- Added canonical, Open Graph and X card metadata with the 1200 × 630 share image to public pages. Public canonicals point to `adventwithfriends.giving`, including Pages preview deployments.
- Fixed `/privacy` to serve the existing privacy document and aligned its canonical URL with the sitemap.
- Expanded the sitemap to all six public pages. Kept `/calendar/` and `/c/` out of it and disallowed those dynamic invite routes in `robots.txt` because they contain calendar-specific material.
- Added `/llms.txt` as an optional concise, fact-checked product summary. It is not treated as a ranking switch or a replacement for normal crawlable pages.
- Put Pricing in the main navigation and linked the public information pages from the home and footer.

## Limits and follow-up

- `robots.txt` allows public pages by default. The private calendar and invite routes remain disallowed; do not add them to the sitemap.
- Search Console and Bing Webmaster Tools are not connected in this checkout. After launch, verify the domain properties and submit `https://adventwithfriends.giving/sitemap.xml`; then inspect indexing and crawl errors. Submission is a discovery request, not an indexing guarantee.
- Cloudflare access for AI search crawlers was not independently checked. The current `robots.txt` does not block public pages by user-agent, but account-level security rules can still affect fetching.
- No rankings, search traffic, AI mentions or citations are claimed. Review qualified impressions, queries and landing pages in Search Console after data accumulates; record ChatGPT or other AI citations as dated samples rather than stable rankings.
- Optional Waffo products remain marked as planned and not on sale. Keep pricing copy and product availability in sync when checkout opens.

## Reference rules

- Google says AI Overviews and AI Mode use the normal Search eligibility and SEO foundations; it does not require `llms.txt` or special AI schema: <https://developers.google.com/search/docs/appearance/ai-features>.
- Google explains that JavaScript pages can need a render queue and that other search engines may not render JavaScript the same way: <https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics>.
- OpenAI says `OAI-SearchBot` must be allowed for content to be eligible for ChatGPT Search; surfacing is not guaranteed: <https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt>.
