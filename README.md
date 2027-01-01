# Beluga

Beluga is a desktop workspace for AI chat, math and geometry tools, and translation. It can run local models in the browser with WebGPU or connect to a local [Ollama](https://ollama.com/) server.

## Features

- AI chat with local WebGPU models or an Ollama server
- Math and geometry workspace
- Translation and verb-conjugation tools
- Installable web app with offline app-shell support
- Windows desktop app packaged as an NSIS installer with Tauri

## Requirements

- Node.js 20.19+ or 22.12+
- Rust stable with the MSVC toolchain
- Microsoft C++ Build Tools
- Microsoft Edge WebView2 Runtime

For local AI features, use a WebGPU-capable browser/device or install and run Ollama separately.

## Development

Install JavaScript dependencies:

```sh
npm install
```

Start the web app:

```sh
npm run dev
```

Start the Tauri desktop app:

```sh
npm run tauri:dev
```

Check TypeScript and build the web app:

```sh
npm run lint
npm run build
```

## Build the Windows installer

On Windows, install the requirements above, then run:

```sh
npm run tauri:build
```

The NSIS setup executable is written to:

```text
src-tauri/target/release/bundle/nsis/
```

## Verify the installer

The SHA-256 checksum for `Beluga_0.1.0_x64-setup.exe` is recorded in [SHA256SUMS.txt](./SHA256SUMS.txt). On Windows, compare it with:

```powershell
Get-FileHash .\Beluga_0.1.0_x64-setup.exe -Algorithm SHA256
```

The installer output folder also contains a `.sha256` sidecar file.

## License

Licensed under the [Eclipse Public License 2.0](./LICENSE) (EPL-2.0).
