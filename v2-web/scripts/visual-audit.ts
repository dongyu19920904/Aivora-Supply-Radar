import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const baseUrl = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3001';
const dailyPath = process.env.AUDIT_DAILY_PATH || '/opportunities/latest';
const outputDir = new URL('../artifacts/visual-audit/', import.meta.url);
await mkdir(outputDir, { recursive: true });

const allCases = [
  { name: 'home-desktop-light', path: '/', width: 1440, height: 1000, theme: 'light', mockOffers: false },
  { name: 'home-desktop-dark', path: '/', width: 1440, height: 1000, theme: 'dark', mockOffers: false },
  { name: 'home-mobile-light', path: '/', width: 390, height: 844, theme: 'light', mockOffers: false },
  { name: 'home-mobile-dark', path: '/', width: 390, height: 844, theme: 'dark', mockOffers: false },
  { name: 'products-desktop-light', path: '/card-products', width: 1440, height: 1000, theme: 'light', mockOffers: false },
  { name: 'products-desktop-dark', path: '/card-products', width: 1440, height: 1000, theme: 'dark', mockOffers: false },
  { name: 'products-mobile-light', path: '/card-products', width: 390, height: 844, theme: 'light', mockOffers: false },
  { name: 'products-mobile-dark', path: '/card-products', width: 390, height: 844, theme: 'dark', mockOffers: false },
  { name: 'platform-chatgpt-desktop-light', path: '/platforms/chatgpt', width: 1440, height: 1000, theme: 'light', mockOffers: false },
  { name: 'platform-chatgpt-mobile-dark', path: '/platforms/chatgpt', width: 390, height: 844, theme: 'dark', mockOffers: false },
  { name: 'all-products-mobile-light', path: '/card-products/all', width: 390, height: 844, theme: 'light', mockOffers: false },
  { name: 'product-detail-desktop-light', path: '/card-products/chatgpt-plus', width: 1440, height: 1000, theme: 'light', mockOffers: false },
  { name: 'product-detail-mobile-dark', path: '/card-products/chatgpt-plus', width: 390, height: 844, theme: 'dark', mockOffers: false },
  { name: 'product-alias-redirect', path: '/card-products/chatgpt-plus-trial', width: 390, height: 844, theme: 'light', mockOffers: false },
  { name: 'opportunities-mobile-light', path: '/opportunities', width: 390, height: 844, theme: 'light', mockOffers: false },
  { name: 'account-daily-desktop-light', path: '/opportunities/latest', width: 1440, height: 1000, theme: 'light', mockOffers: false },
  { name: 'account-daily-desktop-dark', path: '/opportunities/latest', width: 1440, height: 1000, theme: 'dark', mockOffers: false },
  { name: 'account-daily-mobile-light', path: '/opportunities/latest', width: 390, height: 844, theme: 'light', mockOffers: false },
  { name: 'account-daily-mobile-dark', path: '/opportunities/latest', width: 390, height: 844, theme: 'dark', mockOffers: false },
  { name: 'first-sale-guide-desktop-light', path: '/guide/first-sale', width: 1440, height: 1000, theme: 'light', mockOffers: false },
  { name: 'first-sale-guide-desktop-dark', path: '/guide/first-sale', width: 1440, height: 1000, theme: 'dark', mockOffers: false },
  { name: 'first-sale-guide-mobile-light', path: '/guide/first-sale', width: 390, height: 844, theme: 'light', mockOffers: false },
  { name: 'first-sale-guide-mobile-dark', path: '/guide/first-sale', width: 390, height: 844, theme: 'dark', mockOffers: false },
  { name: 'changes-desktop-dark', path: '/changes', width: 1440, height: 1000, theme: 'dark', mockOffers: false },
] as const;
const requestedCases = (process.env.AUDIT_CASE || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const cases = requestedCases.length
  ? allCases.filter((auditCase) => requestedCases.includes(auditCase.name))
  : allCases;
if (requestedCases.length && cases.length !== requestedCases.length) {
  throw new Error(`Unknown visual audit case: ${requestedCases.filter((name) => !allCases.some((auditCase) => auditCase.name === name)).join(', ')}`);
}

// Production 31ac210 (2026-12-30): 50 distinct catalog slugs in each
// responsive layout. Detect a substitution even if the row count matches.
const expectedCatalog = [
  'ai-api-relay', 'apple-id-account', 'chatgpt-codex-service', 'chatgpt-free-account', 'chatgpt-go',
  'chatgpt-plus', 'chatgpt-plus-recharge', 'chatgpt-pro-20x', 'chatgpt-pro-5x', 'chatgpt-team-business',
  'claude-account', 'claude-max-20x', 'claude-max-5x', 'claude-pro-month', 'claude-team-premium',
  'claude-team-standard', 'cursor-account', 'dreamina-account', 'education-email', 'email-account',
  'gemini-pro-recharge', 'gemini-pro-year', 'gemini-ultra', 'gift-card', 'gmail-account',
  'google-phone-verification', 'grok-account', 'grok-super', 'icloud-email', 'identity-verification',
  'kiro-account', 'kiro-pro-account', 'minimax-coding-plan', 'openai-api-credit', 'openai-phone-verification',
  'other-product', 'outlook-account', 'paypal-phone-verification', 'perplexity-account', 'phone-verification',
  'suno-account', 'super-grok', 'super-grok-heavy', 'super-grok-lite', 'telegram-account',
  'telegram-premium', 'virtual-card', 'windsurf-account', 'x-twitter-account', 'x-twitter-premium',
];
const browser = await chromium.launch({ headless: true });
const results: Array<Record<string, unknown>> = [];
let failed = false;

function contrastRatio(colors: { foreground: string; background: string }) {
  const luminance = (value: string) => {
    const [red = 0, green = 0, blue = 0] = (value.match(/[\d.]+/g) || []).map(Number);
    const channels = [red, green, blue].map((channelValue) => {
      const channel = channelValue / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const foreground = luminance(colors.foreground);
  const background = luminance(colors.background);
  return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
}

try {
  for (const auditCase of cases) {
    const context = await browser.newContext({
      viewport: { width: auditCase.width, height: auditCase.height },
      colorScheme: auditCase.theme,
      deviceScaleFactor: 1,
    });
    await context.addInitScript((theme) => {
      localStorage.setItem('aivora-supply-theme', theme);
    }, auditCase.theme);
    const page = await context.newPage();
    if (auditCase.mockOffers) {
      await page.route('**/api/offers/all?**', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({
            items: [
              {
                id: '24bee918-d2f4-4ecf-8ba1-f39f9b369c4a',
                title: 'ChatGPT Plus 独享成品号',
                price: 89,
                status: 'in_stock',
                url: 'https://example.com/product/chatgpt-plus',
                updatedAt: '2026-08-29T06:30:00.000Z',
                shopName: '示例授权渠道',
                category: 'ChatGPT Plus',
                platform: 'OpenAI',
                platformSortOrder: 1,
                productSortOrder: 1,
              },
            ],
            pageInfo: { hasMore: false, nextCursor: null },
          }),
        });
      });
    }
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 6_000));
    });

    const response = await page.goto(`${baseUrl}${auditCase.path === '/opportunities/latest' ? dailyPath : auditCase.path}`, {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    });
    await page.waitForFunction(
      () => Boolean(document.documentElement && document.body),
      undefined,
      { timeout: 10_000 },
    );
    await page.evaluate(() => document.fonts.ready);
    // SSR controls are visible before the client attaches handlers. Do not
    // send the first keyboard/mouse event to an inert server-rendered node.
    const waitForMount = (selector: string) => page.waitForFunction((target) => {
      const element = document.querySelector(target);
      return element && Object.keys(element).some((key) => key.startsWith('__reactProps$'));
    }, selector);
    if (auditCase.path === '/') {
      await waitForMount('footer a[data-retail-store-link]');
      const href = 'https://resets.aivora.cn/';
      const link = page.locator(`main aside a[href="${href}"]`);
      const ssr = await response?.text();
      if (ssr?.match(/<a\b[^>]*href="https:\/\/resets\.aivora\.cn\/"/g)?.length !== 1
        || await page.locator('a[href^="https://resets.aivora.cn"]').count() !== 1
        || await link.count() !== 1 || !await link.isVisible()
        || (await link.innerText()).trim() !== '查询 AI 额度重置时间') throw new Error('reset_link_missing_or_duplicated');
      await link.scrollIntoViewIfNeeded();
      const linkState = await link.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return {
          height: box.height, width: box.width, fits: box.left >= 0 && box.right <= innerWidth,
          hit: element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
          foreground: getComputedStyle(element).color,
          background: getComputedStyle(element.closest('aside')!).backgroundColor,
        };
      });
      console.log(JSON.stringify({ homeCheck: auditCase.name, ...linkState }));
      if (linkState.height < 44 || !linkState.fits || !linkState.hit) throw new Error('reset_link_not_reachable');
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    }
    let catalogDropdownOptionIds: string[] = [];
    if (auditCase.path === '/card-products') {
      const categoryDropdown = page.locator('input[aria-label="平台分类筛选"]');
      if (await categoryDropdown.count()) {
        await waitForMount('input[aria-label="平台分类筛选"]');
        await categoryDropdown.click();
        catalogDropdownOptionIds = await page.locator('[data-dropdown-option]').evaluateAll(
          (nodes) => nodes.map((node) => (node as HTMLElement).dataset.dropdownOption || ''),
        );
        await page.keyboard.press('Escape');
        await page.locator('body').click({ position: { x: 1, y: 1 } });
      }
    }
    const accountDailyModeChecks: Array<{ mode: string; active: boolean; overflow: number }> = [];
    if (auditCase.path === '/opportunities/latest') {
      const modeButtons = page.locator('[data-account-reading-modes] [data-reading-mode]');
      if (await modeButtons.count()) {
        await waitForMount('[data-account-reading-modes] [data-reading-mode="beginner"]');
        for (const mode of ['overview', 'beginner', 'experienced']) {
          await page.locator(`[data-reading-mode="${mode}"]`).click();
          await page.waitForFunction((expected) => (
            document.querySelector('[data-active-reading-mode]')?.getAttribute('data-active-reading-mode') === expected
          ), mode);
          accountDailyModeChecks.push(await page.evaluate((expected) => ({
            mode: expected,
            active: document.querySelector('[data-active-reading-mode]')?.getAttribute('data-active-reading-mode') === expected,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          }), mode));
        }
        await page.getByRole('link', { name: '开始今天的任务', exact: true }).first().click();
        await page.waitForFunction(() => document.querySelector('[data-active-reading-mode]')?.getAttribute('data-active-reading-mode') === 'beginner');
        const taskField = page.getByLabel('今天完成的任务或材料', { exact: true });
        await taskField.fill('浏览器验收记录，不是真实经营数据');
        await page.getByRole('button', { name: '保存本地记录', exact: true }).click();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('[data-merchant-record] textarea')?.value === '浏览器验收记录，不是真实经营数据');
        const downloaded = page.waitForEvent('download');
        await page.getByRole('button', { name: '导出记录', exact: true }).click();
        const download = await downloaded;
        if (!download.suggestedFilename().startsWith('merchant-record-')) throw new Error('record_export_failed');
        page.once('dialog', (dialog) => dialog.accept());
        await page.getByRole('button', { name: '删除当天记录', exact: true }).click();
        await page.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('[data-merchant-record] textarea')?.value === '');
        await page.locator('[data-reading-mode="overview"]').click();
        await page.evaluate(() => window.scrollTo(0, 0));
      }
    }
    const diagnostics = {
      ...(await page.evaluate(() => {
      const visibleCatalogRows = Array.from(
        document.querySelectorAll<HTMLElement>('[data-catalog-product]'),
      ).filter((row) => row.getClientRects().length > 0);
      const catalogActiveStates = visibleCatalogRows.map(
        (row) => row.dataset.activeOffer === 'true',
      );
      const visibleOfferRows = Array.from(
        document.querySelectorAll<HTMLElement>('[data-offer-status]'),
      ).filter((row) => row.getClientRects().length > 0);
      const offerStatuses = visibleOfferRows.map((row) => row.dataset.offerStatus || '');
      const visibleCategorySections = Array.from(
        document.querySelectorAll<HTMLElement>('[data-catalog-category]'),
      ).filter((section) => section.getClientRects().length > 0);
      const categoryIds = visibleCategorySections.map((section) => section.dataset.catalogCategory || '');
      const unavailableBeforeAvailableWithinCategory = visibleCategorySections.some((section) => {
        const states = Array.from(section.querySelectorAll<HTMLElement>('[data-catalog-product]'))
          .filter((row) => row.getClientRects().length > 0)
          .map((row) => row.dataset.activeOffer === 'true');
        return states.some((active, index) => !active && states.slice(index + 1).includes(true));
      });
      const root = document.documentElement;
      const bodyText = document.body?.innerText || '';
      return {
        currentUrl: window.location.href,
        title: document.title,
        dark: root?.classList.contains('dark') ?? false,
        overflow: root ? root.scrollWidth - root.clientWidth : Number.POSITIVE_INFINITY,
        brokenImages: Array.from(document.images)
          .filter((image) => image.complete && image.naturalWidth === 0)
          .map((image) => image.currentSrc || image.src),
        mainText: document.querySelector('main')?.textContent?.trim().length ?? 0,
        catalogProductCount: visibleCatalogRows.length,
        catalogFirstNames: visibleCatalogRows.slice(0, 3).map((row) => row.dataset.catalogName || ''),
        catalogSlugs: visibleCatalogRows.map((row) => row.dataset.catalogSlug || ''),
        catalogNamesUnique: new Set(visibleCatalogRows.map((row) => row.dataset.catalogName || '')).size === visibleCatalogRows.length,
        catalogUnavailableBeforeAvailable: catalogActiveStates.some(
          (active, index) => !active && catalogActiveStates.slice(index + 1).includes(true),
        ),
        catalogUnavailableCount: catalogActiveStates.filter((active) => !active).length,
        catalogSortControl: Boolean(document.querySelector('select[aria-label="商品排序"]')),
        catalogCategoryIds: categoryIds,
        catalogCategoryIdsUnique: new Set(categoryIds).size === categoryIds.length,
        catalogUnavailableBeforeAvailableWithinCategory: unavailableBeforeAvailableWithinCategory,
        catalogCategoryFilterIds: Array.from(document.querySelectorAll<HTMLElement>('[data-catalog-category-filter]'))
          .map((button) => button.dataset.catalogCategoryFilter || ''),
        offerAvailabilityFilterCount: document.querySelectorAll('[data-offer-availability]').length,
        offerZeroInventoryText: /库存\s*[:：]?\s*0(?:\D|$)/.test(bodyText),
        offerUnavailableBeforeAvailable: offerStatuses.some(
          (status, index) => status !== 'in_stock' && offerStatuses.slice(index + 1).includes('in_stock'),
        ),
        unavailableFilterRows: 0,
        unavailableFilterOnlyUnavailable: false,
        unavailableFilterDisabledBuyButtons: 0,
        opportunityLiveDashboard: Boolean(document.querySelector('[data-opportunity-live-dashboard]')),
        opportunitySignalCount: document.querySelectorAll('[data-supply-opportunity]').length,
        opportunityProductLinkCount: document.querySelectorAll('[data-opportunity-product-link]').length,
        opportunitySupplyMap: Boolean(document.querySelector('[data-opportunity-supply-map]')),
        opportunityIndustryArchive: Boolean(document.querySelector('[data-opportunity-industry-archive]')),
        accountDailyNavVisible: Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href="/opportunities/latest"]'))
          .some((link) => link.getClientRects().length > 0 && /日报/.test(link.textContent || '')),
        accountDailyBodyBeforeSupply: (() => {
          const body = document.querySelector<HTMLElement>('article .prose');
          const supply = document.querySelector<HTMLElement>('[data-opportunity-related-supply]');
          return Boolean(body && supply && body.offsetTop < supply.offsetTop);
        })(),
        accountDailyFirstHeading: document.querySelector<HTMLElement>('article .prose h2')?.textContent?.trim() || '',
        accountDailyCanonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href || '',
        accountDailySchema: Boolean(document.querySelector('script[type="application/ld+json"]')),
        firstSaleGuide: Boolean(document.querySelector('main article ol')),
        firstSaleStepCount: document.querySelectorAll('main article ol > li').length,
        firstSaleDailyLink: Boolean(document.querySelector('main article a[href="/opportunities/latest"]')),
        firstSaleCalculatorLink: Boolean(document.querySelector('main article a[href="/profit-calculator"]')),
        accountDailyHeroColors: (() => {
          const element = document.querySelector<HTMLElement>('[data-account-daily-hero] h1');
          if (!element) return { foreground: '', background: '' };
          let background = 'rgb(255, 255, 255)';
          let current: HTMLElement | null = element;
          while (current) {
            const value = getComputedStyle(current).backgroundColor;
            const channels = (value.match(/[\d.]+/g) || []).map(Number);
            if (channels.length >= 3 && (channels[3] ?? 1) > 0) {
              background = value;
              break;
            }
            current = current.parentElement;
          }
          return { foreground: getComputedStyle(element).color, background };
        })(),
        accountDailyHeadingColors: (() => {
          const element = document.querySelector<HTMLElement>('article .prose h2');
          if (!element) return { foreground: '', background: '' };
          let background = 'rgb(255, 255, 255)';
          let current: HTMLElement | null = element;
          while (current) {
            const value = getComputedStyle(current).backgroundColor;
            const channels = (value.match(/[\d.]+/g) || []).map(Number);
            if (channels.length >= 3 && (channels[3] ?? 1) > 0) {
              background = value;
              break;
            }
            current = current.parentElement;
          }
          return { foreground: getComputedStyle(element).color, background };
        })(),
        productDecisionSummary: Boolean(document.querySelector('[data-product-decision-summary]')),
        platformCanonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href || '',
        platformRetailHandoff: Boolean(document.querySelector('[data-retail-handoff]')),
        retailStoreLinkCount: document.querySelectorAll('[data-retail-store-link]').length,
        };
      })),
      catalogDropdownOptionIds,
      accountDailyModeChecks,
    };
    const screenshot = fileURLToPath(new URL(`${auditCase.name}.png`, outputDir));
    await page.screenshot({ path: screenshot, fullPage: true, caret: 'initial' });

    if (auditCase.path === '/card-products/chatgpt-plus') {
      const unavailableFilter = page.locator('[data-offer-availability="unavailable"]');
      if (await unavailableFilter.count()) {
        await Promise.all([
          page.waitForResponse(
            (response) => response.url().includes('/api/products/chatgpt-plus/offers')
              && response.url().includes('availability=unavailable'),
            { timeout: 30_000 },
          ),
          unavailableFilter.click(),
        ]);
        await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
        await page.waitForFunction(() => {
          const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-offer-status]'))
            .filter((row) => row.getClientRects().length > 0);
          return rows.length > 0
            && rows.every((row) => row.dataset.offerStatus !== 'in_stock')
            && rows.every((row) => Boolean(row.querySelector('button:disabled')));
        }, undefined, { timeout: 10_000 }).catch(() => undefined);
        const unavailableFilterDiagnostics = await page.evaluate(() => {
          const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-offer-status]'))
            .filter((row) => row.getClientRects().length > 0);
          return {
            unavailableFilterRows: rows.length,
            unavailableFilterOnlyUnavailable: rows.length > 0
              && rows.every((row) => row.dataset.offerStatus !== 'in_stock'),
            unavailableFilterDisabledBuyButtons: rows.filter(
              (row) => Boolean(row.querySelector('button:disabled')),
            ).length,
          };
        });
        Object.assign(diagnostics, unavailableFilterDiagnostics);
      }
    }

    const status = response?.status() || 0;
    const themeMatches = diagnostics.dark === (auditCase.theme === 'dark');
    const accountDailyHeroContrast = contrastRatio(diagnostics.accountDailyHeroColors);
    const accountDailyHeadingContrast = contrastRatio(diagnostics.accountDailyHeadingColors);
    const catalogFailed = auditCase.path === '/card-products' && (
      diagnostics.catalogProductCount !== 50
      || [...diagnostics.catalogSlugs].sort().join(',') !== expectedCatalog.join(',')
      || !diagnostics.catalogFirstNames[0]?.includes('ChatGPT')
      || !diagnostics.catalogNamesUnique
      || diagnostics.catalogSlugs.some((slug) => [
        'chatgpt-plus-trial',
        'chatgpt-plus-renewal',
        'chatgpt-account',
        'chatgpt-team',
        'claude-pro',
      ].includes(slug))
      || diagnostics.catalogCategoryIds[0] !== 'chatgpt'
      || diagnostics.catalogCategoryIds.join(',') !== 'chatgpt,claude,gemini,grok,ai-coding,ai-creative,email,verification,social,api-payment,other'
      || !diagnostics.catalogCategoryIdsUnique
      || diagnostics.catalogUnavailableBeforeAvailableWithinCategory
      || diagnostics.catalogCategoryFilterIds[1] !== 'chatgpt'
      || diagnostics.catalogDropdownOptionIds[1] !== 'chatgpt'
      || !diagnostics.catalogSortControl
    );
    const detailFailed = auditCase.path === '/card-products/chatgpt-plus' && (
      diagnostics.offerAvailabilityFilterCount !== 3
      || !diagnostics.productDecisionSummary
      || diagnostics.offerZeroInventoryText
      || diagnostics.offerUnavailableBeforeAvailable
      || diagnostics.unavailableFilterOnlyUnavailable !== true
      || diagnostics.unavailableFilterRows !== diagnostics.unavailableFilterDisabledBuyButtons
    );
    const opportunityFailed = auditCase.path === '/opportunities' && (
      !diagnostics.opportunityLiveDashboard
      || diagnostics.opportunitySignalCount < 1
      || diagnostics.opportunityProductLinkCount < 1
      || !diagnostics.opportunitySupplyMap
      || !diagnostics.opportunityIndustryArchive
    );
    const aliasRedirectFailed = auditCase.path === '/card-products/chatgpt-plus-trial'
      && !diagnostics.currentUrl.endsWith('/card-products/chatgpt-plus');
    const accountDailyFailed = auditCase.path === '/opportunities/latest' && (
      !(dailyPath === '/opportunities/latest' ? /\/opportunities\/\d{4}-\d{2}-\d{2}$/.test(new URL(diagnostics.currentUrl).pathname) : new URL(diagnostics.currentUrl).pathname === dailyPath)
      || !diagnostics.accountDailyNavVisible
      || !diagnostics.accountDailyBodyBeforeSupply
      || !diagnostics.accountDailyFirstHeading
      || !diagnostics.accountDailyCanonical.endsWith(new URL(diagnostics.currentUrl).pathname)
      || !diagnostics.accountDailySchema
      || (diagnostics.accountDailyModeChecks.length > 0 && (
        diagnostics.accountDailyModeChecks.length !== 3
        || diagnostics.accountDailyModeChecks.some((item) => !item.active || item.overflow > 1)
      ))
      || (auditCase.theme === 'dark' && accountDailyHeroContrast < 4.5)
      || (auditCase.theme === 'dark' && accountDailyHeadingContrast < 4.5)
    );
    const platformFailed = auditCase.path.startsWith('/platforms/') && (
      !diagnostics.platformCanonical.endsWith(auditCase.path)
      || !diagnostics.platformRetailHandoff
      || diagnostics.retailStoreLinkCount !== 2
      || !/货源|核价/.test(diagnostics.title)
    );
    const firstSaleGuideFailed = auditCase.path === '/guide/first-sale' && (
      !diagnostics.firstSaleGuide
      || diagnostics.firstSaleStepCount !== 6
      || !diagnostics.firstSaleDailyLink
      || !diagnostics.firstSaleCalculatorLink
    );
    const caseFailed = status !== 200
      || diagnostics.overflow > 1
      || diagnostics.brokenImages.length > 0
      || diagnostics.mainText < 80
      || !themeMatches
      || consoleErrors.length > 0
      || catalogFailed
      || detailFailed
      || platformFailed
      || opportunityFailed
      || aliasRedirectFailed
      || accountDailyFailed
      || firstSaleGuideFailed;
    failed ||= caseFailed;
    results.push({
      name: auditCase.name,
      status,
      ...diagnostics,
      themeMatches,
      catalogFailed,
      detailFailed,
      platformFailed,
      opportunityFailed,
      aliasRedirectFailed,
      accountDailyFailed,
      firstSaleGuideFailed,
      accountDailyHeroContrast,
      accountDailyHeadingContrast,
      consoleErrors,
      screenshot,
      result: caseFailed ? 'failed' : 'passed',
    });
    await context.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ status: failed ? 'blocked' : 'publishable', results }, null, 2));
if (failed) process.exitCode = 1;
