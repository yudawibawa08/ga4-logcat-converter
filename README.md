# GA4 Logcat to Implementation Control Converter

A browser-based QA validation utility that parses **Dart (`FirebaseAnalytics`)** implementation snippets and **Android Studio (`FA-SVC`) Logcat** debug output into structured, merged-cell tables ready to paste directly into **Google Sheets** Implementation Control trackers.

> **Language & Scope Notice:** The snippet parser in this tool is specifically designed around **Dart / Flutter `FirebaseAnalytics`** syntax (`logScreenView`, `logEvent`, `AnalyticsEventItem`, `setUserId`, and `setUserProperty`) paired with **Android `FA-SVC` Logcat** output. It is not intended as a universal parser for every programming language or web `dataLayer` format.

---

## Key Capabilities

* **User Properties Identification & Validation:** Detects `setUserId`, `setUserProperty`, `Setting user property:`, and `Removing user property:` / `User property removed:` logs while stripping internal Firebase suffixes (such as `(_id)`) and filtering internal system keys (such as `non_personalized_ads(_npa)`).
* **Event & Screen Name Extraction:** Parses `logScreenView` and `logEvent` snippets alongside `Logging event: ... params=Bundle[{...}]` logcat entries to map screen names and event names cleanly.
* **Event-Scope Parameters:** Extracts event-level parameters from `parameters: { ... }` and compares them against the logged `Bundle` to preserve snippet ordering, highlight missing parameters as **`not showing`** (in bold red), and flag extra logcat keys as **`(out of recommendation)`**.
* **Item-Scope Parameters (`items=[Bundle[{...}]]`):** Parses `AnalyticsEventItem(...)` (including inline items, standalone item variables, `items: [...]`, and nested `parameters: { ... }`), normalizes keys to `snake_case`, preserves snippet order, and highlights item-scope rows in green (`#DCFCE7`) both in preview and when pasted into Google Sheets.
* **Google Sheets Ready Clipboard Export:** Generates `rowspan` merged-cell HTML tables with inline styling so pasting into Google Sheets retains row merges, item-scope highlights, and missing-parameter formatting without header clutter.
* **Custom Columns & Template Variables:** Supports adding or modifying output columns via the **Columns & JS Variables** modal (UI builder or JSON array config) using variables such as `{{screen_name}}`, `{{event_name}}`, `{{param_key}}`, `{{param_value}}`, `{{raw_log}}`, or any bundle/user property key (e.g., `{{message}}`, `{{section}}`, `{{status}}`).

---

## Project Structure

```text
├── index.html   # Application layout and UI structure
├── style.css    # Styling, table layout, and status indicators
└── app.js       # Dart snippet parser, Logcat parser, table builder, and clipboard exporter
