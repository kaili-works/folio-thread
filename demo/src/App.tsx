import { lazy, Suspense, useEffect, useState } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { Icon, IconSprite } from "@/components/Icon";
import { DemoI18nProvider, useDemoI18n } from "./i18n";
import GuideModal from "./components/GuideModal";
import SettingsPage from "./pages/SettingsPage";
import StatsPage from "./pages/StatsPage";
import NotesPage from "./pages/NotesPage";
import MarketPage from "./pages/MarketPage";
import ThemesPage from "./pages/ThemesPage";
import TodayPage from "./pages/TodayPage";

// 书库与阅读器按需加载：EPUB 解析相关的依赖不打进首屏包
const LibraryPage = lazy(() => import("./pages/LibraryPage"));
const ReaderPage = lazy(() => import("./pages/ReaderPage"));

// GitHub Pages 项目站点部署在子路径下，basename 跟随 Vite 的 base。
function routerBasename(): string {
  const base = import.meta.env.BASE_URL;
  return base !== "/" && base.endsWith("/") ? base.slice(0, -1) : base;
}

// 首次打开站点自动展示指南；关闭后不再自动弹出
const GUIDE_SEEN_KEY = "ft_demo_guide_seen";

function Shell() {
  const { locale, t, d, setLocale } = useDemoI18n();
  const { pathname } = useLocation();
  const [guideOpen, setGuideOpen] = useState(false);
  // 阅读器与正式版一样是全屏布局：不渲染顶栏与页脚
  const isReader = pathname.startsWith("/read/");

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(GUIDE_SEEN_KEY) === "1";
    } catch {
      // 隐私模式读不到，仍按首次访问处理
    }
    if (seen || pathname.startsWith("/read/")) return;
    // 首屏是主题与清单：等用户真正进入主题页后再自动出现指南
    if (pathname === "/") return;
    setGuideOpen(true);
    try {
      localStorage.setItem(GUIDE_SEEN_KEY, "1");
    } catch {
      // 写入失败只影响下次是否自动弹出
    }
  }, [pathname]);

  return (
    <div className="demo-shell">
      <IconSprite />

      {/* 与正式版同一套顶栏结构与类名，样式全部来自 globals.css */}
      {!isReader && (
        <header className="app-header">
          <div className="app-header-inner">
            <Link to="/themes" className="app-logo">
              FolioThread
              {t.brandAlt && <em>{t.brandAlt}</em>}
            </Link>

            <nav className="app-nav-desktop">
              <NavLink to="/themes">
                <Icon name="themes" />
                {t.navThemes}
              </NavLink>
              <NavLink to="/library">
                <Icon name="library" />
                {d.navLibrary}
              </NavLink>
              <NavLink to="/today">
                <Icon name="today" />
                {d.navToday}
              </NavLink>
              <NavLink to="/stats">
                <Icon name="stats" />
                {d.navStats}
              </NavLink>
            </nav>

            <div className="app-header-right">
              <NavLink
                to="/market"
                className="app-header-market icon-only"
                aria-label={d.navMarket}
                data-tip={d.navMarket}
              >
                <Icon name="market" />
              </NavLink>
              <NavLink
                to="/notes"
                className="icon-only"
                aria-label={d.navNotes}
                data-tip={d.navNotes}
              >
                <Icon name="note" />
              </NavLink>
              <button
                type="button"
                className="icon-only"
                aria-label={d.navGuide}
                data-tip={d.navGuide}
                onClick={() => setGuideOpen(true)}
              >
                <Icon name="guide" />
              </button>
              <NavLink
                to="/settings"
                className="icon-only"
                aria-label={d.navSettings}
                data-tip={d.navSettings}
              >
                <Icon name="gear" />
              </NavLink>
              <button
                type="button"
                className="icon-only"
                onClick={() => setLocale(locale === "zh" ? "en" : "zh")}
                aria-label={t.switchLanguage}
                data-tip={t.switchLanguage}
              >
                <Icon name="globe" size={16} />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* 手机底栏：顶栏导航在 ≤640 隐藏，这里给五个主入口 */}
      {!isReader && (
        <nav className="app-tabs">
          <NavLink to="/market" aria-label={d.navMarket} title={d.navMarket}>
            <Icon name="market" size={20} />
            <span className="tab-label">{d.tabMarket}</span>
          </NavLink>
          <NavLink
            to="/themes"
            className={({ isActive }) => `tab-plus${isActive ? " active" : ""}`}
            aria-label={d.tabNewTheme}
            title={d.tabNewTheme}
          >
            <span className="plus-circle">
              <Icon name="plus" size={16} />
            </span>
            <span className="tab-label">{d.tabNewTheme}</span>
          </NavLink>
          <NavLink to="/today" aria-label={d.navToday} title={d.navToday}>
            <Icon name="today" size={20} />
            <span className="tab-label">{d.tabToday}</span>
          </NavLink>
          <NavLink to="/library" aria-label={d.navLibrary} title={d.navLibrary}>
            <Icon name="library" size={20} />
            <span className="tab-label">{d.tabLibrary}</span>
          </NavLink>
          <NavLink to="/stats" aria-label={d.navStats} title={d.navStats}>
            <Icon name="stats" size={20} />
            <span className="tab-label">{d.tabStats}</span>
          </NavLink>
        </nav>
      )}

      <main>
        <Suspense fallback={<div className="container app-main demo-note">…</div>}>
          <Routes>
            <Route path="/" element={<Navigate to="/themes" replace />} />
            <Route path="/themes" element={<ThemesPage />} />
            <Route path="/themes/:id" element={<ThemesPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/read/:id" element={<ReaderPage />} />
            <Route path="/today" element={<TodayPage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/market" element={<MarketPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>

      {!isReader && <footer className="demo-footer">{d.footer}</footer>}

      {guideOpen && <GuideModal onClose={() => setGuideOpen(false)} />}
    </div>
  );
}

function NotFound() {
  const { d } = useDemoI18n();
  return (
    <div className="container app-main">
      <h1>404</h1>
      <p className="demo-note">{d.presetNote}</p>
    </div>
  );
}

export default function App() {
  return (
    <DemoI18nProvider>
      <BrowserRouter basename={routerBasename()}>
        <Shell />
      </BrowserRouter>
    </DemoI18nProvider>
  );
}
