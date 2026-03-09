"use client";

import { FormEvent, useMemo, useState } from "react";

type PlatformOption = "react-native-cli" | "expo";

function getFileNameFromDisposition(value: string | null) {
  if (!value) return "myapp.zip";
  const match = /filename="?([^"]+)"?/.exec(value);
  return match?.[1] ?? "myapp.zip";
}

export function BoilerplateGeneratorForm() {
  const [platform, setPlatform] = useState<PlatformOption>("react-native-cli");
  const [appName, setAppName] = useState("");
  const [bundleId, setBundleId] = useState("com.myapp");
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const folderPreview = useMemo(() => {
    const last = bundleId.trim().split(".").at(-1) || appName || "myapp";
    return last.toLowerCase().replace(/[^a-z0-9]+/g, "") || "myapp";
  }, [appName, bundleId]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    setIsError(false);
    setIsLoading(true);

    try {
      const response = await fetch("/api/boilerplate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          platform,
          appName,
          bundleId,
        }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { message?: string };
        throw new Error(data.message || "Could not generate project.");
      }

      const fileName = getFileNameFromDisposition(response.headers.get("Content-Disposition"));
      const zipBlob = await response.blob();
      const downloadUrl = URL.createObjectURL(zipBlob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);

      setMessage(`Download started: ${fileName}`);
      setIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form className="generator-card" onSubmit={onSubmit} data-testid="boilerplate-generator-form">
      <div className="platform-toggle" data-testid="platform-toggle">
        <button
          type="button"
          className={`platform-chip ${platform === "react-native-cli" ? "active" : ""}`}
          onClick={() => setPlatform("react-native-cli")}
          data-testid="platform-rn-cli-button"
        >
          React Native CLI
        </button>
        <button
          type="button"
          className="platform-chip disabled"
          disabled
          aria-disabled
          data-testid="platform-expo-button-disabled"
          title="Expo support is coming soon."
        >
          Expo (Coming Soon)
        </button>
      </div>

      <label className="field" htmlFor="appName">
        <span>App Name</span>
        <input
          id="appName"
          data-testid="app-name-input"
          type="text"
          placeholder="My Awesome App"
          value={appName}
          onChange={(event) => setAppName(event.target.value)}
          required
          minLength={2}
        />
      </label>

      <label className="field" htmlFor="bundleId">
        <span>Bundle Identifier</span>
        <input
          id="bundleId"
          data-testid="bundle-id-input"
          type="text"
          placeholder="com.myapp"
          value={bundleId}
          onChange={(event) => setBundleId(event.target.value)}
          required
        />
      </label>

      <p className="helper" data-testid="folder-preview">
        Download folder preview: <strong>{folderPreview}</strong>
      </p>

      <button
        className="primary-cta"
        type="submit"
        disabled={isLoading}
        data-testid="generate-download-button"
      >
        {isLoading ? "Generating..." : "Generate Boilerplate"}
      </button>

      {message ? (
        <p
          className={`status-message ${isError ? "error" : "success"}`}
          data-testid="generation-status-message"
        >
          {message}
        </p>
      ) : null}
    </form>
  );
}
