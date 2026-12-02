import { useState } from "react";
import {
  PROVIDERS,
  clearAiKey,
  loadAiSettings,
  saveAiSettings,
  testConnection,
  type AiProvider,
  type AiSettings,
} from "../lib/ai";
import { useDemoI18n } from "../i18n";

type TestState = "idle" | "testing" | "ok" | "fail-key" | "fail-network";

export default function SettingsPage() {
  const { d } = useDemoI18n();
  const [settings, setSettings] = useState<AiSettings>(() => loadAiSettings());
  const [testState, setTestState] = useState<TestState>("idle");
  const [saved, setSaved] = useState(false);

  const provider = PROVIDERS[settings.provider];

  const chooseProvider = (next: AiProvider) => {
    setSettings({
      ...settings,
      provider: next,
      model: PROVIDERS[next].models[0],
    });
    setTestState("idle");
  };

  const save = () => {
    saveAiSettings(settings);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  const test = async () => {
    setTestState("testing");
    const result = await testConnection(settings);
    setTestState(result.ok ? "ok" : result.detail === "network" ? "fail-network" : "fail-key");
  };

  const clear = () => {
    clearAiKey();
    setSettings({ ...settings, key: "" });
    setTestState("idle");
  };

  return (
    <div className="container app-main">
      <div className="page-head">
        <span className="kicker">{d.settingsKicker}</span>
        <h1>{d.settingsTitle}</h1>
        <p className="muted">{d.settingsBody}</p>
      </div>

      <div className="demo-settings">
        <div className="demo-field">
          <span className="demo-field-label">{d.providerLabel}</span>
          <div className="demo-segment">
            {(Object.keys(PROVIDERS) as AiProvider[]).map((key) => (
              <button
                key={key}
                type="button"
                className={settings.provider === key ? "active" : ""}
                onClick={() => chooseProvider(key)}
              >
                {PROVIDERS[key].label}
              </button>
            ))}
          </div>
          <span className="demo-note">{provider.baseUrl}</span>
        </div>

        <label className="demo-field">
          <span className="demo-field-label">{d.keyLabel}</span>
          <input
            type="password"
            value={settings.key}
            placeholder={d.keyPlaceholder}
            autoComplete="off"
            onChange={(event) => {
              setSettings({ ...settings, key: event.target.value });
              setTestState("idle");
            }}
          />
        </label>

        <label className="demo-field">
          <span className="demo-field-label">{d.modelLabel}</span>
          <input
            type="text"
            list="demo-ai-models"
            value={settings.model}
            onChange={(event) => setSettings({ ...settings, model: event.target.value })}
          />
          <datalist id="demo-ai-models">
            {provider.models.map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
        </label>

        <p className="demo-note">{d.keyNotice}</p>

        <div className="demo-settings-actions">
          <button type="button" className="demo-button" onClick={save}>
            {saved ? d.saved : d.saveSettings}
          </button>
          <button
            type="button"
            className="demo-button demo-button-ghost"
            onClick={() => void test()}
            disabled={testState === "testing" || !settings.key.trim()}
          >
            {testState === "testing" ? d.testing : d.testConnection}
          </button>
          {settings.key && (
            <button type="button" className="demo-link-button demo-danger" onClick={clear}>
              {d.keyClear}
            </button>
          )}
        </div>

        {testState === "ok" && <p className="demo-status demo-status-ok">{d.testOk}</p>}
        {testState === "fail-key" && (
          <p className="demo-status demo-status-fail">{d.testFailKey}</p>
        )}
        {testState === "fail-network" && (
          <p className="demo-status demo-status-fail">{d.testFailNetwork}</p>
        )}
      </div>
    </div>
  );
}
