import { BoilerplateGeneratorForm } from "@/components/boilerplate-generator-form";

export default function Home() {
  return (
    <div className="page">
      <header className="top-nav" data-testid="top-navbar">
        <div className="brand">
          <div className="brand-icon" />
          <span>NativeKit</span>
        </div>
      </header>

      <main className="content">
        <section className="hero-split" id="generator">
          <div className="hero-copy">
            <p className="eyebrow">Skip Setup. Start Building. ⚡</p>
            <h1 data-testid="hero-title">
              Build Apps.
              <span>Skip the Setup.</span>
            </h1>
            <p className="subtitle">
              NativeKit creates a downloadable React Native CLI starter from your template and
              rewires Android + iOS identifiers to match your app instantly.
            </p>
            <ul className="tag-row">
              <li>Custom bundle id support</li>
              <li>Android + iOS aligned</li>
              <li>CLI starter in one click</li>
            </ul>
            <div className="value-columns" data-testid="value-columns">
              <article>
                <h4>Bundle Ready</h4>
                <p>Maps identifiers like `com.myapp` across project files.</p>
              </article>
              <article>
                <h4>Dual Platform</h4>
                <p>Generates aligned structure for Android and iOS together.</p>
              </article>
              <article>
                <h4>Instant Download</h4>
                <p>One click generates and downloads your starter zip.</p>
              </article>
            </div>
          </div>

          <div className="hero-panel">
            <div className="panel-meta">
              <div className="meta-box">
                <span>Output</span>
                <strong>Zip Boilerplate</strong>
              </div>
              <div className="meta-box">
                <span>Platform</span>
                <strong>RN CLI</strong>
              </div>
              <div className="meta-box muted">
                <span>Expo</span>
                <strong>Coming Soon</strong>
              </div>
            </div>
            <BoilerplateGeneratorForm />
          </div>
        </section>

        <section className="flow-grid" id="flow">
          <article>
            <h3>Define</h3>
            <p>Provide app name and bundle id to personalize the generated source.</p>
          </article>
          <article>
            <h3>Transform</h3>
            <p>NativeKit renames Android package paths and iOS project references consistently.</p>
          </article>
          <article>
            <h3>Launch</h3>
            <p>Download the zip, install dependencies, and run on Android and iOS immediately.</p>
          </article>
        </section>

        <section className="faq" id="faq">
          <h3>Before you start</h3>
          <p>
            <strong>Expo support:</strong> currently disabled in both UI and API. React Native CLI
            generation is live in this version.
          </p>
        </section>
      </main>
    </div>
  );
}
