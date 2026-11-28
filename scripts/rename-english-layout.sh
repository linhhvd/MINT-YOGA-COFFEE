#!/usr/bin/env bash
# One-shot English layout rename (Mint). Run from repo root.
set -euo pipefail
shopt -s globstar nullglob
files=(
  index.html admin-oauth.html
  css/styles.css
  js/main.js js/admin.js js/admin-essays.js js/bot.js js/page-scroll-lock.js
  docs/site-template.md PROJECT.md TODO.md
  .cursor/rules/consistency.mdc .cursor/rules/responsive.mdc .cursor/rules/admin-guest-parity.mdc
)

for f in "${files[@]}"; do
  [[ -f "$f" ]] || continue
  perl -0777 -pi -e '
    s/activity-admin-overlay/admin-overlay/g;
    s/activity-admin-busy/admin-busy/g;
    s/activity-admin-panel/admin-panel/g;
    s/activity-admin-drop/admin-drop/g;
    s/activity-admin-files/admin-files/g;
    s/--activity-admin-btn-height/--admin-btn-height/g;
    s/activity-admin__/admin__/g;
    s/\bactivity-admin\b/admin-bar/g;

    s/news-admin-overlay/notices-admin-overlay/g;
    s/news-admin-form/notices-admin-form/g;
    s/data-news-admin/data-notices-admin/g;
    s/news-admin/notices-admin/g;

    s/essay-admin-overlay/articles-admin-overlay/g;
    s/essay-admin-form/articles-admin-form/g;
    s/data-essay-admin/data-articles-admin/g;
    s/essay-admin/articles-admin/g;

    s/letter-admin-overlay/intro-admin-overlay/g;
    s/data-letter-admin/data-intro-admin/g;
    s/letter-admin-form/intro-admin-form/g;
    s/letter-admin/intro-admin/g;

    s/schedule-admin-overlay/schedule-admin-overlay/g;

    s/essay-overlay/article-overlay/g;
    s/essay-grid/articles-grid/g;
    s/essay-card/article-card/g;
    s/essays__more/articles__more/g;
    s/essays__card/articles__card/g;
    s/essays__/articles__/g;
    s/essays--grid/articles__grid/g;
    s/id="essays-root"/id="articles-root"/g;
    s/#essays-root/#articles-root/g;
    s/essays-root/articles-root/g;
    s/class="essays articles__grid"/class="articles__grid"/g;
    s/class="essays"/class="articles__grid"/g;

    s/news__more/notices__more/g;
    s/news__card/notices__card/g;
    s/news__rest/notices__rest/g;
    s/news__md/notices__md/g;
    s/news__/notices__/g;
    s/id="news-root"/id="notices-root"/g;
    s/#news-root/#notices-root/g;
    s/news-root/notices-root/g;
    s/id="thong-bao-status"/id="notices-status"/g;
    s/thong-bao-status/notices-status/g;
    s/id="bai-viet-status"/id="articles-status"/g;
    s/bai-viet-status/articles-status/g;
    s/class="news-status"/class="notices__status"/g;
    s/class="news"/class="notices"/g;

    s/studio__/intro__/g;
    s/class="section studio"/class="section intro"/g;
    s/\.studio\b/.intro/g;

    s/contact-band/section--contact/g;

    s/reach__side--right/contact__side--right/g;
    s/reach__bot-blink/contact__bot-blink/g;
    s/reach__bot-face/contact__bot-face/g;
    s/reach__bot-leaf/contact__bot-leaf/g;
    s/reach__bot/contact__bot/g;
    s/reach__mid/contact__mid/g;
    s/reach__side/contact__side/g;
    s/reach__/contact__/g;
    s/class="reach"/class="contact__reach"/g;
    s/\.reach\b/.contact__reach/g;

    s/id="lich-notes"/id="schedule-notes"/g;
    s/id="lich-table"/id="schedule-table"/g;
    s/id="lich-status"/id="schedule-status"/g;
    s/id="schedule__status"/id="schedule-status"/g;
    s/lich-notes/schedule-notes/g;
    s/lich-table/schedule-table/g;
    s/lich-status/schedule-status/g;
    s/class="timetable"/class="schedule__table"/g;
    s/class="board"/class="schedule__board"/g;
    s/class="legend"/class="schedule__legend"/g;
    s/class="lich-status"/class="schedule__status"/g;

    s/gioi-thieu/intro/g;
    s/lich-hoc/schedule/g;
    s/thong-bao/notices/g;
    s/bai-viet/articles/g;
    s/lien-lac/contact/g;
    s/noi-dung/main-content/g;

    s/class="video"/class="intro__video"/g;
  ' "$f"
done

# CSS-only: .news selectors (after news-admin → notices-admin)
perl -pi -e 's/\.news\b/.notices/g' css/styles.css

# main.js section config symbols
perl -pi -e '
  s/const NEWS_SECTION/const NOTICES_SECTION/g;
  s/const ESSAY_SECTION/const ARTICLES_SECTION/g;
  s/NEWS_SECTION/NOTICES_SECTION/g;
  s/ESSAY_SECTION/ARTICLES_SECTION/g;
  s/essayCols/articleCols/g;
  s/syncEssayBandMore/syncArticlesBandMore/g;
  s/loadEssaysFromList/loadArticlesFromList/g;
  s/loadNewsFromList/loadNoticesFromList/g;
' js/main.js

echo "rename-english-layout: done"