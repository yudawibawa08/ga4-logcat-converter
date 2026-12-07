// Default column definitions (users can add custom columns like {{message}} via UI or JS config)
  const DEFAULT_COLUMNS = [
    { header: "Screen Name Value", template: "{{screen_name}}", mergePerEvent: true },
    { header: "Event Name", template: "{{event_name}}", mergePerEvent: true },
    { header: "Parameter Value", template: "{{param_value}}", mergePerEvent: false }
  ];

  let CUSTOM_COLUMNS = JSON.parse(JSON.stringify(DEFAULT_COLUMNS));

  const INTERNAL_EVENT_PARAMS = new Set([
    "ga_event_origin(_o)", "ga_event_origin",
    "ga_screen_class(_sc)", "ga_screen_class",
    "ga_screen_id(_si)", "ga_screen_id",
    "ga_screen(_sn)", "ga_screen",
    "ga_previous_class(_pc)", "ga_previous_class",
    "ga_previous_id(_pi)", "ga_previous_id",
    "ga_previous_screen(_pn)", "ga_previous_screen",
    "engagement_time_msec(_et)", "engagement_time_msec",
    "firebase_event_origin", "firebase_screen", "firebase_screen_class", "firebase_screen_id",
    "items"
  ]);

  const INTERNAL_USER_PROPS = new Set([
    "non_personalized_ads(_npa)", "non_personalized_ads",
    "_npa", "_fot", "_fi", "_sid", "_sno", "_se"
  ]);

  const ITEM_KEY_MAP = {
    itemid: "item_id",
    itemname: "item_name",
    itemcategory: "item_category",
    itemcategory2: "item_category2",
    itemcategory3: "item_category3",
    itemcategory4: "item_category4",
    itemcategory5: "item_category5",
    itemvariant: "item_variant",
    itembrand: "item_brand",
    itemlistid: "item_list_id",
    itemlistname: "item_list_name",
    promotionid: "promotion_id",
    promotionname: "promotion_name",
    creativename: "creative_name",
    creativeslot: "creative_slot",
    locationid: "location_id",
    affiliation: "affiliation",
    coupon: "coupon",
    currency: "currency",
    discount: "discount",
    index: "index",
    price: "price",
    quantity: "quantity"
  };

  function resetField(fieldId) {
    const el = document.getElementById(fieldId);
    if (el) {
      el.value = "";
      renderOutput();
    }
  }

  function normalizeQuotes(str) {
    return (str || "")
      .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
      .replace(/[\u2018\u2019\u201A\u201B]/g, "'");
  }

  function stripQuotes(val) {
    if (val === null || val === undefined) return "";
    const s = String(val).trim();
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      return s.slice(1, -1);
    }
    return s;
  }

  function camelToSnake(str) {
    return str
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/([A-Za-z])([0-9])/g, "$1_$2")
      .toLowerCase();
  }

  function normalizeItemParamKey(rawKey) {
    let k = stripQuotes(rawKey).trim();
    if (k.startsWith("item.")) {
      k = k.slice(5);
    }
    const compact = k.replace(/[_\s-]/g, "").toLowerCase();
    if (ITEM_KEY_MAP[compact]) {
      return ITEM_KEY_MAP[compact];
    }
    return camelToSnake(k);
  }

  function normalizeUserPropKey(rawKey) {
    let k = stripQuotes(rawKey).trim();
    k = k.replace(/\(_[a-zA-Z0-9]+\)$/, "");
    return k;
  }

  function extractBalancedBlock(text, openIndex, openChar, closeChar) {
    if (openIndex < 0 || text[openIndex] !== openChar) return null;
    let depth = 0;
    let inString = false;
    let quoteChar = "";
    for (let i = openIndex; i < text.length; i++) {
      const ch = text[i];
      const prev = i > 0 ? text[i - 1] : "";
      if (inString) {
        if (ch === quoteChar && prev !== "\\") {
          inString = false;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        inString = true;
        quoteChar = ch;
        continue;
      }
      if (ch === openChar) depth++;
      else if (ch === closeChar) {
        depth--;
        if (depth === 0) {
          return {
            content: text.slice(openIndex + 1, i),
            endIndex: i
          };
        }
      }
    }
    return null;
  }

  function splitTopLevelArgs(str) {
    const parts = [];
    let current = "";
    let depthParen = 0;
    let depthBrace = 0;
    let depthBracket = 0;
    let inString = false;
    let quoteChar = "";

    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const prev = i > 0 ? str[i - 1] : "";

      if (inString) {
        current += ch;
        if (ch === quoteChar && prev !== "\\") {
          inString = false;
        }
        continue;
      }

      if (ch === '"' || ch === "'") {
        inString = true;
        quoteChar = ch;
        current += ch;
        continue;
      }

      if (ch === "(") depthParen++;
      else if (ch === ")") depthParen--;
      else if (ch === "{") depthBrace++;
      else if (ch === "}") depthBrace--;
      else if (ch === "[") depthBracket++;
      else if (ch === "]") depthBracket--;

      if (ch === "," && depthParen === 0 && depthBrace === 0 && depthBracket === 0) {
        if (current.trim()) parts.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }

    if (current.trim()) parts.push(current.trim());
    return parts;
  }

  function splitTopLevelKeyValue(entry) {
    let depthParen = 0;
    let depthBrace = 0;
    let depthBracket = 0;
    let inString = false;
    let quoteChar = "";

    for (let i = 0; i < entry.length; i++) {
      const ch = entry[i];
      const prev = i > 0 ? entry[i - 1] : "";

      if (inString) {
        if (ch === quoteChar && prev !== "\\") inString = false;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inString = true;
        quoteChar = ch;
        continue;
      }
      if (ch === "(") depthParen++;
      else if (ch === ")") depthParen--;
      else if (ch === "{") depthBrace++;
      else if (ch === "}") depthBrace--;
      else if (ch === "[") depthBracket++;
      else if (ch === "]") depthBracket--;

      if (ch === ":" && depthParen === 0 && depthBrace === 0 && depthBracket === 0) {
        return {
          key: entry.slice(0, i).trim(),
          value: entry.slice(i + 1).trim()
        };
      }
    }
    return null;
  }

  function parseMapEntries(braceContent) {
    const result = [];
    const args = splitTopLevelArgs(braceContent);
    for (const arg of args) {
      const kv = splitTopLevelKeyValue(arg);
      if (!kv) continue;
      const key = stripQuotes(kv.key);
      if (key) {
        result.push({ key, expectedValue: stripQuotes(kv.value) });
      }
    }
    return result;
  }

  function parseAnalyticsEventItem(itemExpr) {
    const keys = [];
    const openParen = itemExpr.indexOf("(");
    if (openParen === -1) return keys;
    const block = extractBalancedBlock(itemExpr, openParen, "(", ")");
    if (!block) return keys;

    const args = splitTopLevelArgs(block.content);
    for (const arg of args) {
      const kv = splitTopLevelKeyValue(arg);
      if (!kv) continue;
      const rawKey = stripQuotes(kv.key);
      if (rawKey === "parameters" && kv.value.startsWith("{")) {
        const innerBrace = extractBalancedBlock(kv.value, 0, "{", "}");
        if (innerBrace) {
          const nestedParams = parseMapEntries(innerBrace.content);
          for (const np of nestedParams) {
            keys.push({
              key: normalizeItemParamKey(np.key),
              expectedValue: np.expectedValue
            });
          }
        }
      } else {
        keys.push({
          key: normalizeItemParamKey(rawKey),
          expectedValue: stripQuotes(kv.value)
        });
      }
    }
    return keys;
  }

  function extractItemsFromList(listContent, itemVarDefs, itemParams) {
    const itemElements = splitTopLevelArgs(listContent);
    for (const el of itemElements) {
      if (el.startsWith("AnalyticsEventItem")) {
        const parsed = parseAnalyticsEventItem(el);
        for (const p of parsed) itemParams.push(p);
      } else if (el.startsWith("{")) {
        const mapBlock = extractBalancedBlock(el, 0, "{", "}");
        if (mapBlock) {
          const parsedMap = parseMapEntries(mapBlock.content);
          for (const p of parsedMap) {
            itemParams.push({
              key: normalizeItemParamKey(p.key),
              expectedValue: p.expectedValue
            });
          }
        }
      } else if (itemVarDefs[el]) {
        for (const p of itemVarDefs[el]) itemParams.push(p);
      }
    }
  }

  // Parse Dev Guide Snippet (Events, Item-Scope, and User Properties)
  function parseDevGuideSnippet(rawSnippet) {
    const text = normalizeQuotes(rawSnippet)
      .replace(/\/\/.*$/gm, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");

    const events = [];
    const userProperties = [];
    const seenUserProps = new Set();

    // 1. Extract standalone AnalyticsEventItem variable declarations
    const itemVarDefs = {};
    const itemAssignRegex = /(?:final|const|var|AnalyticsEventItem)\s+([a-zA-Z0-9_]+)\s*=\s*AnalyticsEventItem\s*\(/g;
    let mItemVar;
    while ((mItemVar = itemAssignRegex.exec(text)) !== null) {
      const varName = mItemVar[1];
      const openIdx = text.indexOf("(", mItemVar.index);
      const block = extractBalancedBlock(text, openIdx, "(", ")");
      if (block) {
        itemVarDefs[varName] = parseAnalyticsEventItem(text.slice(openIdx - "AnalyticsEventItem".length, block.endIndex + 1));
      }
    }

    // 2. Extract setUserId
    const userIdRegex = /\.setUserId\s*\(([\s\S]*?)\)/g;
    let mUid;
    while ((mUid = userIdRegex.exec(text)) !== null) {
      const args = splitTopLevelArgs(mUid[1]);
      let idVal = "";
      for (const arg of args) {
        const kv = splitTopLevelKeyValue(arg);
        if (kv && stripQuotes(kv.key) === "id") {
          idVal = stripQuotes(kv.value);
        } else if (!kv) {
          idVal = stripQuotes(arg);
        }
      }
      if (!seenUserProps.has("user_id")) {
        seenUserProps.add("user_id");
        userProperties.push({ key: "user_id", expectedValue: idVal });
      }
    }

    // 3. Extract setUserProperty in exact order
    const userPropRegex = /\.setUserProperty\s*\(/g;
    let mUp;
    while ((mUp = userPropRegex.exec(text)) !== null) {
      const openIdx = text.indexOf("(", mUp.index);
      const block = extractBalancedBlock(text, openIdx, "(", ")");
      if (!block) continue;
      const args = splitTopLevelArgs(block.content);
      let propName = "";
      let propVal = "";
      for (const arg of args) {
        const kv = splitTopLevelKeyValue(arg);
        if (!kv) continue;
        const k = stripQuotes(kv.key);
        if (k === "name") propName = normalizeUserPropKey(kv.value);
        if (k === "value") propVal = stripQuotes(kv.value);
      }
      if (propName && !seenUserProps.has(propName)) {
        seenUserProps.add(propName);
        userProperties.push({ key: propName, expectedValue: propVal });
      }
    }

    // 4. Extract logScreenView & logEvent in chronological order
    const callRegex = /\.(logScreenView|logEvent)\s*\(/g;
    let currentScreenName = "";
    let mCall;
    while ((mCall = callRegex.exec(text)) !== null) {
      const method = mCall[1];
      const openIdx = text.indexOf("(", mCall.index);
      const block = extractBalancedBlock(text, openIdx, "(", ")");
      if (!block) continue;

      const args = splitTopLevelArgs(block.content);

      if (method === "logScreenView") {
        for (const arg of args) {
          const kv = splitTopLevelKeyValue(arg);
          if (kv && stripQuotes(kv.key) === "screenName") {
            currentScreenName = stripQuotes(kv.value);
          }
        }
      } else if (method === "logEvent") {
        let eventName = "";
        const eventParams = [];
        const itemParams = [];

        for (const arg of args) {
          const kv = splitTopLevelKeyValue(arg);
          if (!kv) continue;
          const topKey = stripQuotes(kv.key);

          if (topKey === "name") {
            eventName = stripQuotes(kv.value);
          } else if (topKey === "parameters" && kv.value.startsWith("{")) {
            const paramBrace = extractBalancedBlock(kv.value, 0, "{", "}");
            if (paramBrace) {
              const paramArgs = splitTopLevelArgs(paramBrace.content);
              for (const pArg of paramArgs) {
                const pKv = splitTopLevelKeyValue(pArg);
                if (!pKv) continue;
                const pKey = stripQuotes(pKv.key);
                if (pKey === "items" && pKv.value.startsWith("[")) {
                  const innerList = extractBalancedBlock(pKv.value, 0, "[", "]");
                  if (innerList) {
                    extractItemsFromList(innerList.content, itemVarDefs, itemParams);
                  }
                } else if (pKey) {
                  eventParams.push({ key: pKey, expectedValue: stripQuotes(pKv.value) });
                }
              }
            }
          } else if (topKey === "items" && kv.value.startsWith("[")) {
            const listBlock = extractBalancedBlock(kv.value, 0, "[", "]");
            if (listBlock) {
              extractItemsFromList(listBlock.content, itemVarDefs, itemParams);
            }
          }
        }

        if (eventName) {
          if (itemParams.length === 0) {
            Object.values(itemVarDefs).forEach(defs => {
              defs.forEach(p => itemParams.push(p));
            });
          }
          events.push({
            screenName: currentScreenName,
            eventName,
            eventParams,
            itemParams
          });
        }
      }
    }

    return { events, userProperties };
  }

  // Parse Bundle key-value pairs cleanly
  function parseBundleContent(bundleStr) {
    const eventMap = {};
    const eventOrder = [];
    const itemGroups = [];

    let cleaned = bundleStr;
    const itemsMatch = /items\s*=\s*\[/.exec(cleaned);
    if (itemsMatch) {
      const bracketStart = cleaned.indexOf("[", itemsMatch.index);
      const listBlock = extractBalancedBlock(cleaned, bracketStart, "[", "]");
      if (listBlock) {
        let searchPos = 0;
        while (searchPos < listBlock.content.length) {
          const bIdx = listBlock.content.indexOf("Bundle[{", searchPos);
          if (bIdx === -1) break;
          const braceStart = bIdx + "Bundle[".length;
          const innerBlock = extractBalancedBlock(listBlock.content, braceStart, "{", "}");
          if (!innerBlock) break;

          const itemMap = {};
          const itemOrder = [];
          const pairs = splitBundlePairs(innerBlock.content);
          for (const pair of pairs) {
            const normK = normalizeItemParamKey(pair.key);
            if (!INTERNAL_EVENT_PARAMS.has(normK)) {
              itemMap[normK] = pair.value;
              if (!itemOrder.includes(normK)) itemOrder.push(normK);
            }
          }
          itemGroups.push({ map: itemMap, order: itemOrder });
          searchPos = innerBlock.endIndex + 2;
        }

        const prefixStart = itemsMatch.index;
        let removeEnd = listBlock.endIndex + 1;
        if (cleaned.slice(removeEnd).startsWith(",")) removeEnd++;
        cleaned = cleaned.slice(0, prefixStart) + cleaned.slice(removeEnd);
      }
    }

    const pairs = splitBundlePairs(cleaned);
    for (const pair of pairs) {
      eventMap[pair.key] = pair.value;
      if (!eventOrder.includes(pair.key)) eventOrder.push(pair.key);
    }

    return { eventMap, eventOrder, itemGroups };
  }

  function splitBundlePairs(str) {
    const pairs = [];
    const regex = /(?:^|,\s*)([a-zA-Z0-9_().-]+)=/g;
    const matches = [];
    let m;
    while ((m = regex.exec(str)) !== null) {
      matches.push({
        key: m[1].trim(),
        valueStart: m.index + m[0].length,
        matchStart: m.index
      });
    }

    for (let i = 0; i < matches.length; i++) {
      const cur = matches[i];
      const nextStart = i + 1 < matches.length ? matches[i + 1].matchStart : str.length;
      const val = str.slice(cur.valueStart, nextStart).trim();
      pairs.push({ key: cur.key, value: val });
    }
    return pairs;
  }

  // Parse Unified Android Studio Logcat (Events + User Properties)
  function parseDebugLogcat(rawLog) {
    const lines = (rawLog || "").split(/\r?\n/);
    const loggedEvents = [];
    const loggedUserProps = {};
    const loggedUserPropOrder = [];

    for (const line of lines) {
      if (!line.trim()) continue;

      const setUpMatch = /Setting user property:\s*([^,]+),\s*(.*)$/.exec(line);
      if (setUpMatch) {
        const rawKey = setUpMatch[1].trim();
        const normKey = normalizeUserPropKey(rawKey);
        const val = setUpMatch[2].trim();
        if (!INTERNAL_USER_PROPS.has(rawKey) && !INTERNAL_USER_PROPS.has(normKey)) {
          loggedUserProps[normKey] = val;
          if (!loggedUserPropOrder.includes(normKey)) {
            loggedUserPropOrder.push(normKey);
          }
        }
        continue;
      }

      const remUpMatch = /(?:Removing user property|User property removed):\s*([^\s,]+)\s*$/.exec(line);
      if (remUpMatch) {
        const rawKey = remUpMatch[1].trim();
        const normKey = normalizeUserPropKey(rawKey);
        if (!INTERNAL_USER_PROPS.has(rawKey) && !INTERNAL_USER_PROPS.has(normKey)) {
          loggedUserProps[normKey] = "null";
          if (!loggedUserPropOrder.includes(normKey)) {
            loggedUserPropOrder.push(normKey);
          }
        }
        continue;
      }

      const evMatch = /Logging event:\s*origin=([^,]+),name=([^,]+),params=Bundle\[\{/.exec(line);
      if (evMatch) {
        const origin = evMatch[1].trim();
        const eventName = evMatch[2].trim();
        const braceStart = line.indexOf("Bundle[{") + "Bundle[".length;
        const bundleBlock = extractBalancedBlock(line, braceStart, "{", "}");
        const bundleContent = bundleBlock ? bundleBlock.content : "";
        const parsedBundle = parseBundleContent(bundleContent);
        const screenName = parsedBundle.eventMap["ga_screen(_sn)"] || parsedBundle.eventMap["ga_screen"] || "";

        loggedEvents.push({
          origin,
          eventName,
          screenName,
          bundleMap: parsedBundle.eventMap,
          bundleOrder: parsedBundle.eventOrder,
          itemGroups: parsedBundle.itemGroups,
          rawLog: line.trim()
        });
      }
    }

    return {
      loggedEvents,
      loggedUserProps,
      loggedUserPropOrder
    };
  }

  // Build unified structured rows for rendering & Google Sheets copying
  function buildImplementationRows() {
    const snippetRaw = document.getElementById("snippetInput").value;
    const debugRaw = document.getElementById("debugInput").value;

    const snippet = parseDevGuideSnippet(snippetRaw);
    const logcat = parseDebugLogcat(debugRaw);

    const blocks = [];
    let totalParams = 0;
    let missingCount = 0;
    let extraCount = 0;
    let itemScopeCount = 0;

    // A. User Properties Block
    const hasSnippetUP = snippet.userProperties.length > 0;
    const hasLogcatUP = logcat.loggedUserPropOrder.length > 0;

    if (hasSnippetUP || hasLogcatUP) {
      const rows = [];
      rows.push({
        isHeaderRow: true,
        paramKey: "",
        paramValue: "",
        isMissing: false,
        isOutOfRec: false,
        isItemScope: false,
        isUserProp: true
      });

      const handledKeys = new Set();

      for (const up of snippet.userProperties) {
        handledKeys.add(up.key);
        totalParams++;
        if (Object.prototype.hasOwnProperty.call(logcat.loggedUserProps, up.key)) {
          rows.push({
            isHeaderRow: false,
            paramKey: up.key,
            paramValue: logcat.loggedUserProps[up.key],
            isMissing: false,
            isOutOfRec: false,
            isItemScope: false,
            isUserProp: true
          });
        } else {
          missingCount++;
          rows.push({
            isHeaderRow: false,
            paramKey: up.key,
            paramValue: "not showing",
            isMissing: true,
            isOutOfRec: false,
            isItemScope: false,
            isUserProp: true
          });
        }
      }

      for (const key of logcat.loggedUserPropOrder) {
        if (handledKeys.has(key)) continue;
        totalParams++;
        extraCount++;
        rows.push({
          isHeaderRow: false,
          paramKey: key,
          paramValue: logcat.loggedUserProps[key],
          isMissing: false,
          isOutOfRec: true,
          isItemScope: false,
          isUserProp: true
        });
      }

      blocks.push({
        screenName: "-",
        eventName: "user_property",
        bundleMap: logcat.loggedUserProps,
        rawLog: "",
        rows
      });
    }

    // B. Event Blocks
    const appEvents = logcat.loggedEvents.filter(ev => ev.eventName !== "screen_view(_vs)");
    const eventsToProcess = appEvents.length > 0 ? appEvents : logcat.loggedEvents;
    const usedSnippetIndices = new Set();

    if (eventsToProcess.length > 0) {
      for (const ev of eventsToProcess) {
        let matchedSnippet = null;
        for (let i = 0; i < snippet.events.length; i++) {
          if (!usedSnippetIndices.has(i) && snippet.events[i].eventName === ev.eventName) {
            matchedSnippet = snippet.events[i];
            usedSnippetIndices.add(i);
            break;
          }
        }
        if (!matchedSnippet && snippet.events.length === 1 && eventsToProcess.length === 1) {
          matchedSnippet = snippet.events[0];
          usedSnippetIndices.add(0);
        }

        const rows = [];
        rows.push({
          isHeaderRow: true,
          paramKey: "",
          paramValue: "",
          isMissing: false,
          isOutOfRec: false,
          isItemScope: false,
          isUserProp: false
        });

        const handledEventKeys = new Set();

        if (matchedSnippet) {
          for (const sp of matchedSnippet.eventParams) {
            handledEventKeys.add(sp.key);
            totalParams++;
            if (Object.prototype.hasOwnProperty.call(ev.bundleMap, sp.key)) {
              rows.push({
                isHeaderRow: false,
                paramKey: sp.key,
                paramValue: ev.bundleMap[sp.key],
                isMissing: false,
                isOutOfRec: false,
                isItemScope: false,
                isUserProp: false
              });
            } else {
              missingCount++;
              rows.push({
                isHeaderRow: false,
                paramKey: sp.key,
                paramValue: "not showing",
                isMissing: true,
                isOutOfRec: false,
                isItemScope: false,
                isUserProp: false
              });
            }
          }
        }

        for (const key of ev.bundleOrder) {
          if (INTERNAL_EVENT_PARAMS.has(key) || handledEventKeys.has(key)) continue;
          totalParams++;
          extraCount++;
          rows.push({
            isHeaderRow: false,
            paramKey: key,
            paramValue: ev.bundleMap[key],
            isMissing: false,
            isOutOfRec: matchedSnippet !== null,
            isItemScope: false,
            isUserProp: false
          });
        }

        const hasSnippetItems = matchedSnippet && matchedSnippet.itemParams.length > 0;
        const hasLogcatItems = ev.itemGroups && ev.itemGroups.length > 0;

        if (hasSnippetItems || hasLogcatItems) {
          const itemGroupsToIterate = hasLogcatItems ? ev.itemGroups : [{ map: {}, order: [] }];

          itemGroupsToIterate.forEach((grp) => {
            const localHandled = new Set();

            if (hasSnippetItems) {
              for (const ip of matchedSnippet.itemParams) {
                localHandled.add(ip.key);
                totalParams++;
                itemScopeCount++;

                if (Object.prototype.hasOwnProperty.call(grp.map, ip.key)) {
                  rows.push({
                    isHeaderRow: false,
                    paramKey: ip.key,
                    paramValue: grp.map[ip.key],
                    isMissing: false,
                    isOutOfRec: false,
                    isItemScope: true,
                    isUserProp: false
                  });
                } else {
                  missingCount++;
                  rows.push({
                    isHeaderRow: false,
                    paramKey: ip.key,
                    paramValue: "not showing",
                    isMissing: true,
                    isOutOfRec: false,
                    isItemScope: true,
                    isUserProp: false
                  });
                }
              }
            }

            for (const key of grp.order) {
              if (localHandled.has(key)) continue;
              totalParams++;
              itemScopeCount++;
              extraCount++;
              rows.push({
                isHeaderRow: false,
                paramKey: key,
                paramValue: grp.map[key],
                isMissing: false,
                isOutOfRec: matchedSnippet !== null,
                isItemScope: true,
                isUserProp: false
              });
            }
          });
        }

        blocks.push({
          screenName: ev.screenName || (matchedSnippet ? matchedSnippet.screenName : ""),
          eventName: ev.eventName,
          bundleMap: ev.bundleMap,
          rawLog: ev.rawLog,
          rows
        });
      }
    } else if (snippet.events.length > 0 && !hasSnippetUP && !hasLogcatUP) {
      for (const snipEv of snippet.events) {
        const rows = [{
          isHeaderRow: true,
          paramKey: "",
          paramValue: "",
          isMissing: false,
          isOutOfRec: false,
          isItemScope: false,
          isUserProp: false
        }];

        for (const sp of snipEv.eventParams) {
          totalParams++;
          missingCount++;
          rows.push({
            isHeaderRow: false,
            paramKey: sp.key,
            paramValue: "not showing",
            isMissing: true,
            isOutOfRec: false,
            isItemScope: false,
            isUserProp: false
          });
        }

        for (const ip of snipEv.itemParams) {
          totalParams++;
          itemScopeCount++;
          missingCount++;
          rows.push({
            isHeaderRow: false,
            paramKey: ip.key,
            paramValue: "not showing",
            isMissing: true,
            isOutOfRec: false,
            isItemScope: true,
            isUserProp: false
          });
        }

        blocks.push({
          screenName: snipEv.screenName,
          eventName: snipEv.eventName,
          bundleMap: {},
          rawLog: "",
          rows
        });
      }
    }

    return {
      blocks,
      stats: {
        blockCount: blocks.length,
        totalParams,
        missingCount,
        extraCount,
        itemScopeCount
      }
    };
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function resolveTemplate(template, block, row) {
    return template.replace(/\{\{\s*([a-zA-Z0-9_().-]+)\s*\}\}/g, (_, token) => {
      if (token === "screen_name") return block.screenName || "";
      if (token === "event_name") return block.eventName || "";
      if (token === "param_value") return row.paramValue || "";
      if (token === "param_key") return row.paramKey || "";
      if (token === "raw_log") return block.rawLog || "";
      if (block.bundleMap && Object.prototype.hasOwnProperty.call(block.bundleMap, token)) {
        return block.bundleMap[token];
      }
      return "";
    });
  }

  function buildTableHtml({ includeHeader, includeBadges }) {
    const { blocks } = buildImplementationRows();
    if (!blocks.length) return "";

    let html = `<table class="ic-table" border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;color:#000000;">`;

    if (includeHeader) {
      html += `<thead><tr>`;
      for (const col of CUSTOM_COLUMNS) {
        html += `<th style="background-color:#f1f5f9;font-weight:bold;text-align:center;border:1px solid #000000;padding:6px 10px;">${escapeHtml(col.header)}</th>`;
      }
      html += `</tr></thead>`;
    }

    html += `<tbody>`;

    for (const block of blocks) {
      const spanCount = block.rows.length;

      block.rows.forEach((row, rIdx) => {
        html += `<tr>`;

        CUSTOM_COLUMNS.forEach((col) => {
          if (col.mergePerEvent) {
            if (rIdx === 0) {
              const val = resolveTemplate(col.template, block, row);
              html += `<td rowspan="${spanCount}" style="border:1px solid #000000;padding:6px 10px;vertical-align:middle;">${escapeHtml(val)}</td>`;
            }
          } else {
            const isParamValueCol = col.template.trim() === "{{param_value}}";
            const cellBg = row.isItemScope ? "background-color:#dcfce7;" : "";
            const tdClass = row.isItemScope ? ` class="item-scope-cell"` : "";

            if (row.isHeaderRow && isParamValueCol) {
              html += `<td${tdClass} style="border:1px solid #000000;padding:6px 10px;vertical-align:middle;${cellBg}"></td>`;
              return;
            }

            let contentHtml = "";
            if (isParamValueCol) {
              // Place parameter name (left) BEFORE value / not showing (right)
              if (includeBadges && row.paramKey) {
                const tagClass = row.isItemScope
                  ? "key-tag item-tag"
                  : row.isUserProp
                  ? "key-tag up-tag"
                  : "key-tag";
                contentHtml += `<span class="param-meta"><span class="${tagClass}">${escapeHtml(row.paramKey)}</span></span>`;
              }

              if (row.isMissing) {
                contentHtml += `<span class="not-showing" style="color:#dc2626;font-weight:bold;">not showing</span>`;
              } else {
                contentHtml += escapeHtml(row.paramValue);
                if (row.isOutOfRec) {
                  contentHtml += ` <span class="out-of-rec" style="color:#b45309;font-style:italic;">(out of recommendation)</span>`;
                }
              }
            } else {
              const val = resolveTemplate(col.template, block, row);
              contentHtml = escapeHtml(val);
            }

            html += `<td${tdClass} style="border:1px solid #000000;padding:6px 10px;vertical-align:middle;${cellBg}">${contentHtml}</td>`;
          }
        });

        html += `</tr>`;
      });
    }

    html += `</tbody></table>`;
    return html;
  }

  function renderOutput() {
    const { blocks, stats } = buildImplementationRows();
    const pillsEl = document.getElementById("statsPills");
    const container = document.getElementById("previewContainer");

    if (!blocks.length) {
      pillsEl.innerHTML = `<span class="pill">Waiting for input...</span>`;
      container.innerHTML = `<div class="empty-state">Paste a <strong>Dev Guide Snippet</strong> and/or <strong>Android Studio Logcat Debug Result</strong> on the left to generate your Google Sheets Implementation Control table.</div>`;
      return;
    }

    let pillsHtml = `<span class="pill">${stats.blockCount} Block${stats.blockCount > 1 ? "s" : ""}</span>`;
    pillsHtml += `<span class="pill">${stats.totalParams} Parameter${stats.totalParams !== 1 ? "s" : ""}</span>`;
    if (stats.itemScopeCount > 0) {
      pillsHtml += `<span class="pill green">${stats.itemScopeCount} Item-Scope</span>`;
    }
    if (stats.missingCount > 0) {
      pillsHtml += `<span class="pill red">${stats.missingCount} Not Showing</span>`;
    }
    if (stats.extraCount > 0) {
      pillsHtml += `<span class="pill amber">${stats.extraCount} Out of Rec</span>`;
    }
    pillsEl.innerHTML = pillsHtml;

    const showBadges = document.getElementById("showKeyBadgesToggle").checked;
    container.innerHTML = buildTableHtml({
      includeHeader: true,
      includeBadges: showBadges
    });
  }

  async function copyTableForSheets() {
    const cleanHtml = buildTableHtml({
      includeHeader: false,
      includeBadges: false
    });

    if (!cleanHtml) return;

    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = cleanHtml;
    const plainRows = [];
    tempDiv.querySelectorAll("tr").forEach(tr => {
      const cells = [];
      tr.querySelectorAll("th, td").forEach(td => cells.push(td.innerText.trim()));
      plainRows.push(cells.join("\t"));
    });
    const plainText = plainRows.join("\n");

    const btn = document.getElementById("copyBtn");
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        const htmlBlob = new Blob([cleanHtml], { type: "text/html" });
        const textBlob = new Blob([plainText], { type: "text/plain" });
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": htmlBlob,
            "text/plain": textBlob
          })
        ]);
      } else {
        await navigator.clipboard.writeText(plainText);
      }
      btn.classList.add("copied");
      btn.innerHTML = `<span>&#10003; Copied! Paste in Google Sheets (Ctrl/Cmd+V)</span>`;
      setTimeout(() => {
        btn.classList.remove("copied");
        btn.innerHTML = `<span>&#128203; Copy Table for Google Sheets</span>`;
      }, 2200);
    } catch (err) {
      const offscreen = document.createElement("div");
      offscreen.style.position = "fixed";
      offscreen.style.left = "-9999px";
      offscreen.innerHTML = cleanHtml;
      document.body.appendChild(offscreen);
      const range = document.createRange();
      range.selectNodeContents(offscreen);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand("copy");
      sel.removeAllRanges();
      document.body.removeChild(offscreen);

      btn.classList.add("copied");
      btn.innerHTML = `<span>&#10003; Copied! Paste in Google Sheets</span>`;
      setTimeout(() => {
        btn.classList.remove("copied");
        btn.innerHTML = `<span>&#128203; Copy Table for Google Sheets</span>`;
      }, 2200);
    }
  }

  // Modal Controls
  function openModal() {
    renderColumnBuilder();
    document.getElementById("jsConfigEditor").value = JSON.stringify(CUSTOM_COLUMNS, null, 2);
    document.getElementById("configModal").classList.add("open");
  }

  function closeModal() {
    document.getElementById("configModal").classList.remove("open");
  }

  function switchModalTab(tab) {
    const isUi = tab === "ui";
    document.getElementById("tabUiBtn").classList.toggle("active", isUi);
    document.getElementById("tabJsBtn").classList.toggle("active", !isUi);
    document.getElementById("uiBuilderPane").style.display = isUi ? "block" : "none";
    document.getElementById("jsConfigPane").style.display = isUi ? "none" : "block";

    if (!isUi) {
      syncColumnsFromUiBuilder();
      document.getElementById("jsConfigEditor").value = JSON.stringify(CUSTOM_COLUMNS, null, 2);
    } else {
      try {
        const parsed = JSON.parse(document.getElementById("jsConfigEditor").value);
        if (Array.isArray(parsed)) {
          CUSTOM_COLUMNS = parsed;
          renderColumnBuilder();
        }
      } catch (e) {}
    }
  }

  function renderColumnBuilder() {
    const listEl = document.getElementById("columnList");
    listEl.innerHTML = "";
    CUSTOM_COLUMNS.forEach((col, idx) => {
      const row = document.createElement("div");
      row.className = "col-row";
      row.innerHTML = `
        <input type="text" class="col-header-input" placeholder="Column Header" value="${escapeHtml(col.header)}" />
        <input type="text" class="col-tpl-input" placeholder="e.g. {{message}}" value="${escapeHtml(col.template)}" />
        <label class="toggle-label">
          <input type="checkbox" class="col-merge-input" ${col.mergePerEvent ? "checked" : ""} />
          <span>Merge Rows</span>
        </label>
        <button type="button" class="btn-danger" onclick="removeColumnRow(${idx})">Remove</button>
      `;
      listEl.appendChild(row);
    });
  }

  function addColumnRow() {
    syncColumnsFromUiBuilder();
    CUSTOM_COLUMNS.push({
      header: "Custom Column",
      template: "{{message}}",
      mergePerEvent: false
    });
    renderColumnBuilder();
  }

  function removeColumnRow(index) {
    syncColumnsFromUiBuilder();
    if (CUSTOM_COLUMNS.length <= 1) return;
    CUSTOM_COLUMNS.splice(index, 1);
    renderColumnBuilder();
  }

  function syncColumnsFromUiBuilder() {
    const rows = document.querySelectorAll("#columnList .col-row");
    if (!rows.length) return;
    const updated = [];
    rows.forEach(r => {
      updated.push({
        header: r.querySelector(".col-header-input").value.trim() || "Column",
        template: r.querySelector(".col-tpl-input").value.trim(),
        mergePerEvent: r.querySelector(".col-merge-input").checked
      });
    });
    CUSTOM_COLUMNS = updated;
  }

  function resetDefaultColumns() {
    CUSTOM_COLUMNS = JSON.parse(JSON.stringify(DEFAULT_COLUMNS));
    renderColumnBuilder();
    document.getElementById("jsConfigEditor").value = JSON.stringify(CUSTOM_COLUMNS, null, 2);
  }

  function saveModalConfig() {
    const isJsVisible = document.getElementById("jsConfigPane").style.display !== "none";
    if (isJsVisible) {
      try {
        const parsed = JSON.parse(document.getElementById("jsConfigEditor").value);
        if (!Array.isArray(parsed) || !parsed.length) {
          alert("CUSTOM_COLUMNS must be a non-empty JSON array.");
          return;
        }
        CUSTOM_COLUMNS = parsed;
      } catch (err) {
        alert("Invalid JSON syntax: " + err.message);
        return;
      }
    } else {
      syncColumnsFromUiBuilder();
    }
    closeModal();
    renderOutput();
  }

  // Sample Presets
  function loadSample(type) {
    const snipEl = document.getElementById("snippetInput");
    const dbgEl = document.getElementById("debugInput");

    if (type === "clear") {
      snipEl.value = "";
      dbgEl.value = "";
      renderOutput();
      return;
    }

    if (type === "login") {
      snipEl.value = `await FirebaseAnalytics.instance.logScreenView(
  screenName: "login screen",
  screenClass: "LoginScreen",
);

await FirebaseAnalytics.instance.logEvent(
  name: "additional_service_click",
  parameters: {
    "name": "buy sim",
    "section": "login",
  },
);`;
      dbgEl.value = `Logging event: origin=app,name=additional_service_click,params=Bundle[{ga_event_origin(_o)=app, ga_screen_class(_sc)=LoginScreen, ga_screen_id(_si)=-7430640334001035861, ga_screen(_sn)=login screen, name=explore xl product and services, section=login}]`;
    }

    if (type === "error") {
      snipEl.value = `await FirebaseAnalytics.instance.logScreenView(
  screenName: "error screen",
  screenClass: "ErrorScreen",
);

await FirebaseAnalytics.instance.logEvent(
  name: "error_log",
  parameters: {
    "message": "number inactive",
    "type": "full screen",
    "previous_screen": "login screen",
    "error_code": "123",
    "error_code_fe": "321",
    "previous_event": "login_click",
    "feature_name": "login",
  },
);`;
      dbgEl.value = `Logging event: origin=app,name=error_log,params=Bundle[{error_code_fe=140-02-05-08-429, ga_event_origin(_o)=app, ga_screen_class(_sc)=ErrorScreen, ga_screen_id(_si)=-7430640334001035825, ga_screen(_sn)=error screen, type=full screen, previous_event=verification_otp, message=general error, feature_name=login, previous_screen=verification account screen}]`;
    }

    if (type === "ecommerce") {
      snipEl.value = `await FirebaseAnalytics.instance.logScreenView(
  screenName: "payment success screen",
  screenClass: "PaymentSuccessScreen",
);

await FirebaseAnalytics.instance.logEvent(
  name: "purchase",
  parameters: {
    "transaction_id": "TRX-998877",
    "currency": "IDR",
    "value": 120000.0,
    "payment_method": "gopay",
  },
  items: [
    AnalyticsEventItem(
      itemId: "vd_123",
      itemName: "premium monthly 5gb",
      itemCategory: "video",
      itemVariant: "disney+",
      itemBrand: "lifestyle",
      coupon: "vidio voucher",
      promotionId: "null",
      promotionName: "null",
      price: 150000.0,
      discount: 30000.0,
      index: 1,
      parameters: {
        "item_validity": "28 days",
      },
    ),
  ],
);`;
      dbgEl.value = `Logging event: origin=app,name=purchase,params=Bundle[{ga_event_origin(_o)=app, ga_screen_class(_sc)=PaymentSuccessScreen, ga_screen_id(_si)=-7430640334001035999, ga_screen(_sn)=payment success screen, currency=IDR, value=120000.0, transaction_id=TRX-998877, payment_method=gopay, extra_debug_flag=true, items=[Bundle[{item_name=premium monthly 5gb, item_brand=lifestyle, coupon=vidio voucher, item_variant=disney+, item_validity=28 days, index=1, price=150000.0, discount=30000.0, item_category=video, promotion_name=null, promotion_id=null, item_id=vd_123, unrecommended_item_tag=promo_abc}]]}]`;
    }

    if (type === "user_property") {
      snipEl.value = `await FirebaseAnalytics.instance.setUserId(id: "123456");

await FirebaseAnalytics.instance.setUserProperty(name: "user_id", value: "123456");
await FirebaseAnalytics.instance.setUserProperty(name: "device_id", value: "device12345");
await FirebaseAnalytics.instance.setUserProperty(name: "user_type", value: "prepaid");
await FirebaseAnalytics.instance.setUserProperty(name: "user_operator", value: "xl");
await FirebaseAnalytics.instance.setUserProperty(name: "user_point", value: "37500");
await FirebaseAnalytics.instance.setUserProperty(name: "user_balance", value: "37500");
await FirebaseAnalytics.instance.setUserProperty(name: "msisdn", value: "123445");
await FirebaseAnalytics.instance.setUserProperty(name: "user_flex_balance", value: "null");
await FirebaseAnalytics.instance.setUserProperty(name: "user_spend_limit", value: "null");
await FirebaseAnalytics.instance.setUserProperty(name: "user_status", value: "active");
await FirebaseAnalytics.instance.setUserProperty(name: "user_grace_period", value: "2026-07-22");
await FirebaseAnalytics.instance.setUserProperty(name: "user_member_status", value: "blue");
await FirebaseAnalytics.instance.setUserProperty(name: "user_roaming", value: "false");
await FirebaseAnalytics.instance.setUserProperty(name: "device_5g", value: "true");
await FirebaseAnalytics.instance.setUserProperty(name: "location_5g", value: "true");
await FirebaseAnalytics.instance.setUserProperty(name: "activated_5g", value: "true");
await FirebaseAnalytics.instance.setUserProperty(name: "have_5g_package", value: "true");
await FirebaseAnalytics.instance.setUserProperty(name: "active_partnership_1", value: "gemini eligible");
await FirebaseAnalytics.instance.setUserProperty(name: "active_partnership_2", value: "youtube active");
await FirebaseAnalytics.instance.setUserProperty(name: "active_partnership_3", value: "null");`;

      dbgEl.value = `2026-11-26 16:38:46.213 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: non_personalized_ads(_npa), 0
2026-11-26 16:38:47.414 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_id(_id), 680273720
2026-11-26 16:38:47.476 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_type_family, prepaid
2026-11-26 16:38:49.506 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: segment, prepaid
2026-11-26 16:38:49.565 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: account_type, PREPAID
2026-11-26 16:38:49.606 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_type, prepaid
2026-11-26 16:38:49.633 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_operator, xl
2026-11-26 16:38:49.653 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: device_id, bf66420abf917b4a
2026-11-26 16:38:50.967 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_balance, 0-10000
2026-11-26 16:38:50.981 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_point, 10001+
2026-11-26 16:38:51.002 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: msisdn, 14a17899e6ef165005df98a46bce648c
2026-11-26 16:38:51.014 14347-20789 FA-SVC                  com.google.android.gms               D  Removing user property: user_flex_balance
2026-11-26 16:38:51.016 14347-20789 FA-SVC                  com.google.android.gms               D  User property removed: user_flex_balance
2026-11-26 16:38:51.027 14347-20789 FA-SVC                  com.google.android.gms               D  Removing user property: user_spend_limit
2026-11-26 16:38:51.029 14347-20789 FA-SVC                  com.google.android.gms               D  User property removed: user_spend_limit
2026-11-26 16:38:51.042 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_status, active
2026-11-26 16:38:51.056 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_grace_period, none
2026-11-26 16:38:51.068 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_member_status, infinite
2026-11-26 16:38:51.083 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: user_roaming, false
2026-11-26 16:38:51.100 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: device_5g, true
2026-11-26 16:38:51.108 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: location_5g, true
2026-11-26 16:38:51.113 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: activated_5g, true
2026-11-26 16:38:51.122 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: have_5g_package, false
2026-11-26 16:38:51.137 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: active_partnership_1, null
2026-11-26 16:38:51.150 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: active_partnership_2, null
2026-11-26 16:38:51.163 14347-20789 FA-SVC                  com.google.android.gms               V  Setting user property: active_partnership_3, null`;
    }

    if (type === "combined") {
      snipEl.value = `await FirebaseAnalytics.instance.setUserId(id: "680273720");
await FirebaseAnalytics.instance.setUserProperty(name: "user_type", value: "prepaid");
await FirebaseAnalytics.instance.setUserProperty(name: "user_status", value: "active");
await FirebaseAnalytics.instance.setUserProperty(name: "active_partnership_1", value: "gemini eligible");

await FirebaseAnalytics.instance.logScreenView(
  screenName: "verification account screen",
  screenClass: "VerificationAccountScreen",
);

await FirebaseAnalytics.instance.logEvent(
  name: "login",
  parameters: {
    "first_login": "true",
    "type": "prepaid",
    "method": "otp",
  },
);`;

      dbgEl.value = `2026-11-26 16:38:47.414 14347-20789 FA-SVC com.google.android.gms V Setting user property: user_id(_id), 680273720
2026-11-26 16:38:47.540 14347-20789 FA-SVC com.google.android.gms V Setting user property: user_type, prepaid
2026-11-26 16:38:47.610 14347-20789 FA-SVC com.google.android.gms V Setting user property: user_status, active
2026-11-26 16:38:49.506 14347-20789 FA-SVC com.google.android.gms V Setting user property: segment, prepaid
2026-11-26 16:38:51.200 14347-20789 FA-SVC com.google.android.gms V Logging event: origin=app,name=login,params=Bundle[{method=otp, first_login=false, ga_event_origin(_o)=app, ga_screen_class(_sc)=VerificationAccountScreen, ga_screen_id(_si)=-7430640334001035847, ga_screen(_sn)=verification account screen}]`;
    }

    renderOutput();
  }

  document.getElementById("snippetInput").addEventListener("input", renderOutput);
  document.getElementById("debugInput").addEventListener("input", renderOutput);

  // Initialize with empty forms on first load
  loadSample("clear");
