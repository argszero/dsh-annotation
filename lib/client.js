window.__ModuleLoader__.load({
	id: "@argszero/dsh-annotation",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		// src/client/anchor.ts
		/**
		* 按原话把锚点找回来。
		*
		* 先找前后文也对得上的那一处；前后文对不上（比如前后也被改过）时，退而取离
		* 当时偏移量最近的那一处。一处都没有就是没找到，返回 undefined。
		* @param anchor - 当初记下的引文锚点。
		* @param source - 现在这段文本。
		* @returns 找到的位置；找不到、或原话为空时 undefined。
		*/
		function locate(anchor, source) {
			const { text } = anchor;
			if (text === "") return void 0;
			if (anchor.before === "" && anchor.after === "" && source === text) return {
				start: 0,
				end: text.length
			};
			const occurrences = [];
			for (let index = source.indexOf(text); index !== -1; index = source.indexOf(text, index + 1)) {
				occurrences.push(index);
				if (occurrences.length > 64) break;
			}
			if (occurrences.length === 0) return void 0;
			const chosen = occurrences.find((index) => source.slice(Math.max(0, index - anchor.before.length), index) === anchor.before && source.slice(index + text.length, index + text.length + anchor.after.length) === anchor.after) ?? occurrences.reduce((best, index) => Math.abs(index - anchor.offset) < Math.abs(best - anchor.offset) ? index : best);
			return {
				start: chosen,
				end: chosen + text.length
			};
		}
		/**
		* 引文连同前后文，用来显示和送出。
		* @param anchor - 引文锚点。
		* @returns 去掉两头空白的这一段话。
		*/
		function quoteBlockOf(anchor) {
			return `${anchor.before}${anchor.text}${anchor.after}`.trim();
		}
		// src/client/text-map.ts
		/**
		* Every text node under an element, in document order, with its offset.
		* @param root - element to walk.
		* @returns the spans; the offsets are positions in {@link textOf}.
		*/
		function textNodesOf(root) {
			const spans = [];
			const walker = root.ownerDocument?.createTreeWalker(root, NodeFilter.SHOW_TEXT) ?? null;
			if (walker === null) return spans;
			let cursor = 0;
			for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
				const text = node;
				spans.push({
					node: text,
					start: cursor
				});
				cursor += text.data.length;
			}
			return spans;
		}
		/**
		* The element's whole text, as `Range.toString()` sees it.
		* @param root - element to read.
		* @returns every text node's data, concatenated.
		*/
		function textOf(root) {
			let text = "";
			for (const span of textNodesOf(root)) text += span.node.data;
			return text;
		}
		/**
		* The offset of a range endpoint within the element's text.
		* @param root - element the offset is measured in.
		* @param container - node the endpoint sits in.
		* @param offset - endpoint offset within that node.
		* @returns the position in {@link textOf}, or undefined when the node is not
		*   inside `root`.
		*/
		function offsetOf(root, container, offset) {
			const spans = textNodesOf(root);
			if (container.nodeType === Node.TEXT_NODE) {
				const span = spans.find((candidate) => candidate.node === container);
				return span === void 0 ? void 0 : span.start + Math.min(offset, span.node.data.length);
			}
			const child = [...container.childNodes][offset] ?? null;
			if (child === null) {
				for (let index = spans.length - 1; index >= 0; index--) {
					const span = spans[index];
					if (container.contains(span.node)) return span.start + span.node.data.length;
				}
				return;
			}
			return spans.find((span) => child === span.node || child.contains(span.node))?.start;
		}
		/**
		* A range covering one span of the element's text.
		* @param root - element the offsets are measured in.
		* @param start - first character, inclusive.
		* @param end - last character, exclusive.
		* @returns the range, or undefined when either end falls outside the text.
		*/
		function rangeOfSpan(root, start, end) {
			const spans = textNodesOf(root);
			const point = (offset, tail) => {
				for (const span of spans) {
					const stop = span.start + span.node.data.length;
					if (offset < stop || tail && offset === stop && span.node.data.length > 0) return {
						node: span.node,
						offset: offset - span.start
					};
				}
				const last = spans[spans.length - 1];
				return last === void 0 ? void 0 : {
					node: last.node,
					offset: last.node.data.length
				};
			};
			const from = point(start, false);
			const to = point(end, true);
			if (from === void 0 || to === void 0) return void 0;
			const range = root.ownerDocument?.createRange();
			if (range === void 0 || range === null) return void 0;
			range.setStart(from.node, from.offset);
			range.setEnd(to.node, to.offset);
			return range;
		}
		// src/client/capture.ts
		/**
		* Turning a live browser selection into an anchor, at the one moment it exists.
		*
		* The conversation dispatches a gesture synchronously, and that dispatch is the
		* last moment the selection is still on the page. So everything the anchor
		* needs — the selected words, the text around them, and where the selection sat
		* in the reply — is read here, in one pass, and nothing is deferred.
		*
		* The reply is not addressed by a DOM node or a character index of its own.
		* Both are rebuilt from scratch whenever the conversation re-renders, so the
		* anchor keeps words instead: the quote, plus 32 characters on each side. The
		* offset is recorded too, but only as the tie-breaker when the same words
		* appear twice.
		*/
		/**
		* Read the selection the browser currently holds inside one interaction area.
		* @param area - the mounted text interaction area to stay within.
		* @returns the captured anchor and its source element, or undefined when there
		*   is no single usable selection inside the area.
		*/
		function captureSelection(area) {
			const selection = window.getSelection();
			if (selection === null || selection.rangeCount !== 1 || selection.isCollapsed) return void 0;
			const range = selection.getRangeAt(0);
			const source = sourceOf(range.startContainer, area);
			if (source === void 0 || source !== sourceOf(range.endContainer, area)) return void 0;
			const whole = textOf(source);
			const start = offsetOf(source, range.startContainer, range.startOffset);
			const end = offsetOf(source, range.endContainer, range.endOffset);
			if (start === void 0 || end === void 0 || end <= start) return void 0;
			const quote = whole.slice(start, end);
			const lead = quote.length - quote.trimStart().length;
			const text = quote.trim();
			if (text === "") return void 0;
			const from = start + lead;
			return {
				source,
				anchor: {
					kind: "quote",
					text,
					before: whole.slice(Math.max(0, from - 32), from),
					after: whole.slice(from + text.length, from + text.length + 32),
					offset: from
				}
			};
		}
		/** The nearest text interaction source containing a node, if it is in the area. */
		function sourceOf(node, area) {
			const source = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node)?.closest("[data-text-interaction-source]") ?? void 0;
			if (source === void 0) return void 0;
			if (source.closest("[hidden], [inert], [data-text-interaction-exclude]") !== null) return void 0;
			return area === null || area.contains(source) ? source : void 0;
		}
		// src/client/highlight.ts
		/**
		* Painting the mark on words we do not own.
		*
		* `CSS.highlights` colours a text range without touching the element tree, so
		* the conversation keeps rendering exactly as it did and the mark disappears
		* with one call. A browser without the API gets no marks; every other part of
		* the plugin still works, which is the point — a mark is a convenience, the
		* annotation is the feature.
		*/
		/** Name of the highlight this plugin registers, one per annotation set. */
		const HIGHLIGHT = "dsh-annotation";
		/**
		* Whether this browser can paint marks at all.
		* @returns true when both the registry and the range container exist.
		*/
		function canHighlight() {
			const caps = globalThis;
			return caps.CSS?.highlights !== void 0 && caps.CSS?.Highlight !== void 0;
		}
		/**
		* Replace the painted marks.
		* @param ranges - ranges to paint; an empty list clears them.
		* @returns whether the browser accepted the marks.
		*/
		function paint(ranges) {
			const caps = globalThis;
			const registry = caps.CSS?.highlights;
			const Highlight = caps.CSS?.Highlight;
			if (registry === void 0 || Highlight === void 0) return false;
			if (ranges.length === 0) {
				registry.delete(HIGHLIGHT);
				return true;
			}
			registry.set(HIGHLIGHT, new Highlight(...ranges));
			return true;
		}
		/** Remove every mark this plugin painted. */
		function clearPaint() {
			globalThis.CSS?.highlights?.delete(HIGHLIGHT);
		}
		// src/client/locales.ts
		/** Dictionary namespace owned by this plugin. */
		const NS = "annotation";
		/** English copy. */
		const en = {
			"quote.add": "Annotate",
			"quote.placeholder": "What about this?",
			"quote.cancel": "Cancel",
			"region.add": "Add region",
			"region.inside": "In the box",
			"region.cells": "Range",
			"region.none": "No objects",
			"lines.add": "Add lines",
			"panel.title": "Annotations",
			"panel.empty": "Nothing marked yet.",
			"panel.send": "Send",
			"panel.clear": "Clear",
			"panel.remove": "Remove",
			"panel.close": "Close",
			"panel.stale": "The original text is gone; this is what it said.",
			"chip.label": "Annotations",
			"chip.count": "{count} marked",
			"preview.loading": "Rendering page…",
			"preview.unsupported": "This file type has no page view.",
			"preview.failed": "Could not render this file.",
			"preview.open": "Open the built-in preview",
			"preview.select": "Drag a box over the page",
			"preview.cancel": "Cancel"
		};
		/** Chinese copy. */
		const zh = {
			"quote.add": "批注",
			"quote.placeholder": "这里要说什么？",
			"quote.cancel": "取消",
			"region.add": "加入",
			"region.inside": "框内",
			"region.cells": "区域",
			"region.none": "无对象",
			"lines.add": "加入",
			"panel.title": "批注",
			"panel.empty": "还没有标记。",
			"panel.send": "发送",
			"panel.clear": "清空",
			"panel.remove": "移除",
			"panel.close": "关闭",
			"panel.stale": "原话已找不到，以下是当时的原文。",
			"chip.label": "批注",
			"chip.count": "已标记 {count} 处",
			"preview.loading": "正在渲染这一页…",
			"preview.unsupported": "这种文件没有页面视图。",
			"preview.failed": "打不开这个文件。",
			"preview.open": "打开发厂预览",
			"preview.select": "在页面上拉一个框",
			"preview.cancel": "取消"
		};
		// src/client/model.ts
		/** 存储键的前缀，按会话接上会话 id。 */
		const STORAGE_PREFIX = "dsh.annotation:";
		/**
		* 一个会话的存储键。
		* @param sessionId - 会话 id。
		* @returns 这个会话的批注存在哪个键下面。
		*/
		function storageKeyOf(sessionId) {
			return `${STORAGE_PREFIX}${sessionId}`;
		}
		/**
		* 读回一批批注。
		*
		* 存储里的东西可能是上一个版本写的、可能被手改坏，所以这里一律不抛：
		* 认不出的条目直接丢掉，留下的都是能用的。
		* @param raw - 存储里读到的那段文本，没存过时是 null。
		* @returns 这个会话的批注，按记下的顺序。
		*/
		function decodeAnnotations(raw) {
			if (raw === null || raw === "") return [];
			let parsed;
			try {
				parsed = JSON.parse(raw);
			} catch {
				return [];
			}
			if (!Array.isArray(parsed)) return [];
			const kept = [];
			for (const entry of parsed) {
				if (typeof entry !== "object" || entry === null) continue;
				const value = entry;
				if (typeof value.id !== "string" || typeof value.sessionId !== "string") continue;
				if (typeof value.note !== "string" || typeof value.at !== "number") continue;
				const anchor = value.anchor;
				if (anchor === void 0 || typeof anchor !== "object") continue;
				if (!isAnchor(anchor)) continue;
				kept.push({
					id: value.id,
					sessionId: value.sessionId,
					anchor,
					note: value.note,
					at: value.at,
					...value.stale === true ? { stale: true } : {}
				});
			}
			return kept;
		}
		/** 认一认这条锚点是不是三种之一，字段够不够用。 */
		function isAnchor(value) {
			if (typeof value !== "object" || value === null) return false;
			const anchor = value;
			if (anchor.kind === "quote") return typeof anchor.text === "string" && typeof anchor.before === "string" && typeof anchor.after === "string" && typeof anchor.offset === "number";
			if (anchor.kind === "lines") return typeof anchor.path === "string" && typeof anchor.start === "number" && typeof anchor.end === "number" && Array.isArray(anchor.lines) && anchor.lines.every((line) => typeof line === "string");
			if (anchor.kind === "region") {
				const rect = anchor.rect;
				return typeof anchor.path === "string" && typeof anchor.page === "number" && rect !== void 0 && typeof rect === "object" && [
					"x",
					"y",
					"w",
					"h"
				].every((key) => typeof rect[key] === "number") && Array.isArray(anchor.inside) && anchor.inside.every((name) => typeof name === "string") && (anchor.cells === void 0 || typeof anchor.cells === "string");
			}
			return false;
		}
		/**
		* 把一批批注写成存储里的那段文本。
		* @param annotations - 这个会话的批注。
		* @returns 可以直接塞进存储的字符串。
		*/
		function encodeAnnotations(annotations) {
			return JSON.stringify(annotations);
		}
		/** 空状态，界面拿它当默认值。 */
		const EMPTY_STATE = {
			sessions: {},
			drafts: {},
			open: {}
		};
		/** 一个会话的批注队列，没攒过时是空数组。 */
		function annotationsOf(state, sessionId) {
			return state.sessions[sessionId] ?? [];
		}
		/** 造一个 id：时间加一段随机，同一个会话里不会撞。 */
		function mintId() {
			return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
		}
		/**
		* 造一份批注存储。
		* @param storage - 浏览器本地存储；给不了（隐私模式、服务端渲染）就只留在内存里。
		* @param now - 取当前时刻，测试里可换。
		* @param mint - 造 id，测试里可换。
		* @returns 界面和插件体共用的那一份。
		*/
		function createAnnotationStore(storage, now = Date.now, mint = mintId) {
			const listeners = /* @__PURE__ */ new Set();
			let state = EMPTY_STATE;
			const cache = /* @__PURE__ */ new Map();
			const load = (sessionId) => {
				const cached = cache.get(sessionId);
				if (cached !== void 0) return cached;
				let raw = null;
				try {
					raw = storage?.getItem(storageKeyOf(sessionId)) ?? null;
				} catch {
					raw = null;
				}
				const loaded = decodeAnnotations(raw);
				cache.set(sessionId, loaded);
				return loaded;
			};
			const publish = (next) => {
				state = next;
				for (const listener of listeners) listener();
			};
			const write = (sessionId, list) => {
				cache.set(sessionId, list);
				try {
					if (list.length === 0) storage?.removeItem(storageKeyOf(sessionId));
					else storage?.setItem(storageKeyOf(sessionId), encodeAnnotations(list));
				} catch {}
				publish({
					...state,
					sessions: {
						...state.sessions,
						[sessionId]: list
					}
				});
			};
			const listOf = (sessionId) => state.sessions[sessionId] ?? load(sessionId);
			return {
				getSnapshot: () => state,
				subscribe(listener) {
					listeners.add(listener);
					return () => {
						listeners.delete(listener);
					};
				},
				add(annotation) {
					const withoutSame = listOf(annotation.sessionId).filter((existing) => !sameAnchor(existing.anchor, annotation.anchor));
					const id = annotation.id === "" ? mint() : annotation.id;
					write(annotation.sessionId, [...withoutSame, {
						...annotation,
						id,
						at: annotation.at || now()
					}]);
				},
				setNote(sessionId, id, note) {
					write(sessionId, listOf(sessionId).map((item) => item.id === id ? {
						...item,
						note
					} : item));
				},
				setStale(sessionId, id, stale) {
					write(sessionId, listOf(sessionId).map((item) => {
						if (item.id !== id) return item;
						const { stale: _dropped, ...rest } = item;
						return stale ? {
							...rest,
							stale: true
						} : rest;
					}));
				},
				remove(sessionId, id) {
					write(sessionId, listOf(sessionId).filter((item) => item.id !== id));
				},
				clear(sessionId) {
					write(sessionId, []);
				},
				hydrate(sessionId) {
					if (state.sessions[sessionId] !== void 0) return;
					const loaded = load(sessionId);
					if (loaded.length === 0) return;
					state = {
						...state,
						sessions: {
							...state.sessions,
							[sessionId]: loaded
						}
					};
				},
				draftOf(sessionId) {
					return state.drafts[sessionId];
				},
				setDraft(draft) {
					publish({
						...state,
						drafts: {
							...state.drafts,
							[draft.sessionId]: draft
						}
					});
				},
				clearDraft(sessionId) {
					const { [sessionId]: _dropped, ...rest } = state.drafts;
					publish({
						...state,
						drafts: rest
					});
				},
				panelOpen(sessionId) {
					return state.open[sessionId] === true;
				},
				togglePanel(sessionId, open) {
					const next = open ?? !state.open[sessionId];
					publish({
						...state,
						open: {
							...state.open,
							[sessionId]: next
						}
					});
				}
			};
		}
		/** 两条锚点是不是指向同一块，用来防止连点两次记两条。 */
		function sameAnchor(left, right) {
			if (left.kind !== right.kind) return false;
			if (left.kind === "quote" && right.kind === "quote") return left.text === right.text && left.offset === right.offset;
			if (left.kind === "lines" && right.kind === "lines") return left.path === right.path && left.start === right.start && left.end === right.end;
			if (left.kind === "region" && right.kind === "region") return left.path === right.path && left.page === right.page && left.rect.x === right.rect.x && left.rect.y === right.rect.y && left.rect.w === right.rect.w && left.rect.h === right.rect.h;
			return false;
		}
		// src/client/styles.ts
		/**
		* The plugin's whole stylesheet, injected once.
		*
		* It travels as a string rather than a compiled CSS module because an installed
		* plugin has no stylesheet pipeline of its own. Colours are mixed from
		* `currentColor` instead of naming theme tokens, so a mark or a panel follows
		* whatever the surrounding surface already uses, in light and dark alike.
		*/
		/** Attribute marking the style element, so a reload replaces rather than stacks it. */
		const STYLE_ID = "dsh-annotation-styles";
		/** Every rule the plugin draws. */
		const STYLES = `
.dsh-annotation-action {
  position: absolute;
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 260px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  background: Canvas;
  color: CanvasText;
  box-shadow: 0 8px 24px rgb(0 0 0 / 22%);
  font: inherit;
  font-size: 13px;
}
.dsh-annotation-action__quote {
  max-height: 96px;
  overflow: auto;
  padding: 6px 8px;
  border-left: 3px solid color-mix(in srgb, currentColor 30%, transparent);
  border-radius: 4px;
  background: color-mix(in srgb, currentColor 7%, transparent);
  white-space: pre-wrap;
}
.dsh-annotation-action textarea {
  min-height: 44px;
  resize: vertical;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: color-mix(in srgb, currentColor 4%, transparent);
  color: inherit;
  font: inherit;
}
.dsh-annotation-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}
.dsh-annotation-actions button {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: color-mix(in srgb, currentColor 6%, transparent);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.dsh-annotation-actions button[data-primary] {
  border-color: transparent;
  background: color-mix(in srgb, currentColor 82%, transparent);
  color: Canvas;
}
.dsh-annotation-actions button:disabled {
  cursor: default;
  opacity: 0.5;
}
.dsh-annotation-seat {
  position: relative;
  display: inline-flex;
}
.dsh-annotation-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: color-mix(in srgb, currentColor 8%, transparent);
  color: inherit;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.dsh-annotation-panel {
  position: absolute;
  z-index: 39;
  inset-inline-end: 0;
  bottom: calc(100% + 8px);
  display: flex;
  flex-direction: column;
  width: 380px;
  max-height: 60vh;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  background: Canvas;
  color: CanvasText;
  box-shadow: 0 12px 32px rgb(0 0 0 / 24%);
  font: inherit;
  font-size: 13px;
}
.dsh-annotation-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent);
  font-weight: 600;
}
.dsh-annotation-panel__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: auto;
  padding: 12px;
}
.dsh-annotation-panel__empty {
  padding: 16px 12px;
  opacity: 0.65;
}
.dsh-annotation-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 5%, transparent);
}
.dsh-annotation-item__where {
  font-size: 12px;
  opacity: 0.7;
  word-break: break-all;
}
.dsh-annotation-item__quote {
  max-height: 72px;
  overflow: auto;
  white-space: pre-wrap;
  padding-left: 8px;
  border-left: 3px solid color-mix(in srgb, currentColor 30%, transparent);
}
.dsh-annotation-item__stale {
  font-size: 12px;
  opacity: 0.7;
}
.dsh-annotation-item textarea {
  min-height: 36px;
  resize: vertical;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: color-mix(in srgb, currentColor 4%, transparent);
  color: inherit;
  font: inherit;
}
.dsh-annotation-panel__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid color-mix(in srgb, currentColor 12%, transparent);
}
`;
		/**
		* Put the stylesheet on the page, once.
		* @param document - the document to style.
		* @returns a disposer that removes it again.
		*/
		function installStyles(document) {
			if (document.querySelector(`style[data-plugin='${STYLE_ID}']`) !== null) return () => {};
			const style = document.createElement("style");
			style.dataset["plugin"] = STYLE_ID;
			style.textContent = STYLES;
			document.head.append(style);
			return () => {
				style.remove();
			};
		}
		// src/client/view.ts
		/**
		* One session's slice of the annotation state, and the mutations its
		* components may perform.
		*
		* Three slot components share one store: the card beside the reply, the badge
		* beside the composer, and the panel under it. Each of them is scoped to a
		* session and must re-render only when that session moved. Handing every one
		* of them the whole state would wake all three on every keystroke in any other
		* session, so each registration gets a view that reshapes the state once per
		* change and returns that same object until the next one.
		*/
		/**
		* Build the observable view of one session.
		* @param store - the session-keyed store created once in `apply`.
		* @param sessionId - the session this view is scoped to.
		* @returns an observable whose snapshot is a new object only when the state moved.
		*/
		function sessionSource(store, sessionId) {
			let cached = {
				annotations: [],
				draft: void 0,
				open: false
			};
			let seen = void 0;
			return {
				getSnapshot() {
					const state = store.getSnapshot();
					if (state === seen) return cached;
					seen = state;
					cached = {
						annotations: annotationsOf(state, sessionId),
						draft: state.drafts[sessionId],
						open: state.open[sessionId] === true
					};
					return cached;
				},
				subscribe: (listener) => store.subscribe(listener)
			};
		}
		/**
		* Build the inject face a session-scope registration hands its component.
		* @param store - the session-keyed store.
		* @param sessionId - the session this registration is scoped to.
		* @param deliver - sends the composed batch into that session.
		* @param now - reads the clock; tests may replace it.
		* @returns the hooks compartment the renderer binds, plus the callbacks.
		*/
		function sessionInject(store, sessionId, deliver, now = Date.now) {
			return {
				hooks: { annotations: sessionSource(store, sessionId) },
				face: {
					commit(note) {
						const draft = store.draftOf(sessionId);
						if (draft === void 0) return;
						store.add({
							id: "",
							sessionId,
							anchor: draft.anchor,
							note,
							at: now()
						});
						store.clearDraft(sessionId);
					},
					discard() {
						store.clearDraft(sessionId);
					},
					note(id, text) {
						store.setNote(sessionId, id, text);
					},
					remove(id) {
						store.remove(sessionId, id);
					},
					clear() {
						store.clear(sessionId);
					},
					toggle(open) {
						store.togglePanel(sessionId, open);
					},
					async send(text) {
						if (text.trim() === "") return false;
						return deliver(sessionId, text);
					}
				}
			};
		}
		// src/client/AnnotationAction.tsx
		/**
		* The card that appears beside the reply once a selection is admitted.
		*
		* By the time this renders, the words are already recorded: the gesture handler
		* captured them while the selection was still on the page. So the card reads
		* the draft rather than the selection, and the user may click anywhere and lose
		* the highlight without losing the annotation.
		*/
		/**
		* Render the annotate card.
		* @param props - copy, the captured anchor, and the two ways out.
		* @returns the card body, or nothing when no selection was captured.
		*/
		function AnnotationAction({ t, useAnnotations, face, dismiss }) {
			const draft = useAnnotations((view) => view.draft);
			const [note, setNote] = (0, react.useState)("");
			const field = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				field.current?.focus();
			}, []);
			const anchor = draft?.anchor;
			if (anchor === void 0) return null;
			const leave = () => {
				face.discard();
				dismiss();
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-annotation-action",
				role: "dialog",
				"aria-label": t("quote.add"),
				onKeyDown: (event) => {
					if (event.key === "Escape") leave();
					if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && note.trim() !== "") {
						face.commit(note);
						dismiss();
					}
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-annotation-action__quote",
						children: describe(anchor)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
						ref: field,
						value: note,
						placeholder: t("quote.placeholder"),
						onChange: (event) => {
							setNote(event.target.value);
						}
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-annotation-actions",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: leave,
							children: t("quote.cancel")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							"data-primary": true,
							disabled: note.trim() === "",
							onClick: () => {
								face.commit(note);
								dismiss();
							},
							children: t("quote.add")
						})]
					})
				]
			});
		}
		/** What the card shows above the field: the words, or where the mark points. */
		function describe(anchor) {
			if (anchor.kind === "quote") return anchor.text;
			if (anchor.kind === "lines") return `${anchor.path}:${anchor.start}-${anchor.end}`;
			return `${anchor.path} · ${anchor.page}`;
		}
		// src/client/AnnotationChip.tsx
		/**
		* Render the badge.
		* @param props - copy, the pending queue, and the panel state.
		* @returns the badge, or nothing when the queue is empty.
		*/
		function AnnotationChip({ t, useAnnotations, face }) {
			const count = useAnnotations((view) => view.annotations.length);
			const open = useAnnotations((view) => view.open);
			if (count === 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "dsh-annotation-chip",
				"aria-expanded": open,
				"aria-label": t("chip.label"),
				onClick: () => {
					face.toggle();
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					children: "▣"
				}), t("chip.count", { count })]
			});
		}
		// src/client/region.ts
		/** 比例的精度：一位小数，约等于一千像素宽的一页上十分之一像素。 */
		const PRECISION = .1;
		/** 一个数在记法里的样子：最多一位小数，末尾的零不写。 */
		function decimal(value) {
			const fixed = (Math.round(value / PRECISION) * PRECISION).toFixed(1);
			return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
		}
		/**
		* 把矩形写成标准的 `xywh=percent:l,t,w,h`。
		* @param rect - 比例矩形。
		* @returns 可以直接写进消息、别人也读得懂的那个字符串。
		*/
		function formatRect(rect) {
			return `xywh=percent:${decimal(rect.x)},${decimal(rect.y)},${decimal(rect.w)},${decimal(rect.h)}`;
		}
		/** 多条的编号后面，续行缩进多少空格。 */
		const INDENT = "   ";
		/** 引文被截断之后，末尾那一句。 */
		function truncated(total) {
			return `…共 ${total} 行`;
		}
		/**
		* 把引文写成带 `> ` 的那几行，超出的截掉并在末尾标出原有多少行。
		* @param lines - 引文的每一行。
		* @returns 可以逐行放进消息的文本。
		*/
		function quoteLines(lines) {
			const quoted = lines.slice(0, 20).map((line) => `> ${line.length > 400 ? `${line.slice(0, 400)}…` : line}`);
			if (lines.length > 20) quoted.push(truncated(lines.length));
			return quoted;
		}
		/** 一条批注位置在文件里的写法。 */
		function positionOf(path, anchor) {
			if (anchor.kind === "lines") return `${path}:${anchor.start}-${anchor.end}`;
			if (anchor.kind === "region") return `${path} 第 ${anchor.page} 页`;
			return path;
		}
		/**
		* 一条批注拆成消息里的那几行，不带编号也不带缩进。
		* @param annotation - 一条批注。
		* @returns 按顺序排好的行。
		*/
		function composeItem(annotation) {
			const { anchor } = annotation;
			const lines = [];
			if (anchor.kind === "quote") {
				const block = quoteBlockOf(anchor);
				lines.push(...quoteLines(block.split("\n")));
				if (needsSelection(block, anchor.text)) lines.push(`选中：\`${inline(anchor.text)}\``);
			} else {
				lines.push(positionOf(anchor.path, anchor));
				if (anchor.kind === "lines") {
					lines.push(...quoteLines(anchor.lines));
					const selected = selectedLinesOf(anchor);
					if (selected !== void 0) lines.push(`选中：\`${inline(selected)}\``);
				} else {
					lines.push(formatRect(anchor.rect));
					lines.push(`框内：${anchor.inside.length === 0 ? "无对象" : anchor.inside.join("、")}`);
					if (anchor.cells !== void 0) lines.push(`区域：${anchor.cells}`);
				}
			}
			if (annotation.stale === true) lines.push("（原话已找不到，以上是当时的原文）");
			const note = annotation.note.trim();
			if (note !== "") lines.push(...note.split("\n"));
			return lines;
		}
		/**
		* 把一批批注写成一条消息。
		*
		* 只有一条时不编号——编号对一条没有信息，反而多占一行；没写内容的批注不发，
		* 一条都不剩时返回空字符串，发送按钮据此不可用。
		* @param annotations - 待发队列。
		* @returns 一条可以直接发出去的消息；一条都不剩时是空字符串。
		*/
		function composeMessage(annotations) {
			const written = annotations.filter((annotation) => annotation.note.trim() !== "");
			if (written.length === 0) return "";
			const items = written.map(composeItem);
			if (items.length === 1) return items[0].join("\n");
			return items.map((lines, index) => {
				const [first, ...rest] = lines;
				return [`${index + 1}. ${first}`, ...rest.map((line) => `${INDENT}${line}`)].join("\n");
			}).join("\n\n");
		}
		/** 消息里用的那一行字：把里面的反引号换成单引号，免得把整段格式弄坏。 */
		function inline(text) {
			return text.replace(/`/gu, "'").replace(/\n/gu, " ");
		}
		/** 选中的是不是整段——是就不写「选中：」那一行了，重复一遍没有新信息。 */
		function needsSelection(block, text) {
			return text.trim() !== "" && text.trim() !== block;
		}
		/** 文件批注里真正选中的那几行；没单独选过就是整个范围。 */
		function selectedLinesOf(anchor) {
			const select = anchor.select;
			if (select === void 0) return anchor.lines.length === 1 ? anchor.lines[0] : void 0;
			if (select.start === anchor.start && select.end === anchor.end) return void 0;
			const offset = select.start - anchor.start;
			const count = select.end - select.start + 1;
			const picked = anchor.lines.slice(Math.max(0, offset), Math.max(0, offset) + count);
			return picked.length === 0 ? void 0 : picked.join("\n");
		}
		// src/client/AnnotationPanel.tsx
		/**
		* The pending queue, and the one button that turns it into a message.
		*
		* Everything here is draft state: the list lives in this browser, keyed by
		* session, and only the composed message reaches the model. Removing a mark or
		* clearing the queue costs nothing on the host side, which is why both are
		* available without confirmation.
		*/
		/**
		* Render the panel.
		* @param props - copy, the queue, and its mutations.
		* @returns the panel, or nothing while it is closed.
		*/
		function AnnotationPanel({ t, useAnnotations, face }) {
			const open = useAnnotations((view) => view.open);
			const annotations = useAnnotations((view) => view.annotations);
			if (!open) return null;
			const message = composeMessage(annotations);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-annotation-panel",
				role: "dialog",
				"aria-label": t("panel.title"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-annotation-panel__head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("panel.title") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsh-annotation-chip",
							"aria-label": t("panel.close"),
							onClick: () => {
								face.toggle(false);
							},
							children: "×"
						})]
					}),
					annotations.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-annotation-panel__empty",
						children: t("panel.empty")
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-annotation-panel__list",
						children: annotations.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Item, {
							item,
							t,
							face
						}, item.id))
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsh-annotation-panel__foot dsh-annotation-actions",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: annotations.length === 0,
							onClick: () => {
								face.clear();
							},
							children: t("panel.clear")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							"data-primary": true,
							disabled: message === "",
							onClick: () => {
								face.send(message).then((accepted) => {
									if (accepted) face.clear();
								});
							},
							children: t("panel.send")
						})]
					})
				]
			});
		}
		/** One annotation: where it points, what it said, and the sentence about it. */
		function Item({ item, t, face }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-annotation-item",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-annotation-item__where",
						children: whereOf(item)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-annotation-item__quote",
						children: quoteOf(item)
					}),
					item.stale === true && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-annotation-item__stale",
						children: t("panel.stale")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
						value: item.note,
						placeholder: t("quote.placeholder"),
						onChange: (event) => {
							face.note(item.id, event.target.value);
						}
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsh-annotation-actions",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => {
								face.remove(item.id);
							},
							children: t("panel.remove")
						})
					})
				]
			});
		}
		/** The position line: a path and a line range, a path and a page, or the words. */
		function whereOf(item) {
			const { anchor } = item;
			if (anchor.kind === "lines") return `${anchor.path}:${anchor.start}-${anchor.end}`;
			if (anchor.kind === "region") return `${anchor.path} · ${anchor.page}${anchor.cells === void 0 ? "" : ` · ${anchor.cells}`}`;
			return anchor.text.slice(0, 80);
		}
		/** What was marked: quoted words, or what the file says is inside the box. */
		function quoteOf(item) {
			const { anchor } = item;
			if (anchor.kind === "quote") return anchor.text;
			if (anchor.kind === "lines") return anchor.lines.join("\n");
			return anchor.inside.length === 0 ? "—" : anchor.inside.join("、");
		}
		// src/client/index.tsx
		/** Services this plugin needs before it can register anything. */
		const inject = [
			"slots",
			"locale",
			"sessions",
			"uiConversation"
		];
		/** The interaction id; it also keys this plugin's surface in the Chat slot. */
		const INTERACTION = "annotation";
		/**
		* Register the store, the marks, the gesture, and the three surfaces.
		* @param ctx - the client root context.
		*/
		function apply(ctx) {
			const store = createAnnotationStore(browserStorage());
			ctx.effect(() => ctx.locale.register(NS, {
				en,
				zh
			}), "annotation: dictionaries");
			ctx.effect(() => installStyles(document), "annotation: stylesheet");
			ctx.effect(() => watchMarks(store), "annotation: marks");
			ctx.effect(() => ctx.uiConversation.interactions.register({
				id: INTERACTION,
				onInteraction(request) {
					if (request.trigger !== "selection" || !request.hasSelection) return;
					const binding = ctx.sessions.binding(request.sessionId);
					if (binding === void 0 || binding.session.getSnapshot().removed === true) return;
					const captured = captureSelection(null);
					if (captured === void 0) return;
					store.setDraft({
						sessionId: request.sessionId,
						anchor: captured.anchor,
						at: Date.now()
					});
					request.open();
				}
			}), "annotation: selection gesture");
			const faceOf = (sessionId) => sessionInject(store, sessionId, deliver.bind(null, ctx));
			ctx.slots.inject("conversation.chat.text-interaction", () => ctx.slots.register({
				name: "conversation.chat.text-interaction",
				key: INTERACTION,
				locale: NS,
				inject: (sessionId) => faceOf(sessionId)
			}, AnnotationAction));
			ctx.slots.inject("conversation.input.right", () => ctx.slots.register({
				name: "conversation.input.right",
				id: "annotation-seat",
				order: -20,
				locale: NS,
				inject: (sessionId) => faceOf(sessionId)
			}, ComposerSeat));
		}
		/**
		* The badge and, under it, the panel.
		*
		* Both live in one registration because the panel is positioned against the
		* badge: one wrapper gives them the box they are laid out in, and keeps a
		* second slot entry from having to agree about where the other one sits.
		* @param props - copy, the queue, and its mutations.
		* @returns the seat.
		*/
		function ComposerSeat({ t, useAnnotations, face }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-annotation-seat",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AnnotationChip, {
					t,
					useAnnotations,
					face
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AnnotationPanel, {
					t,
					useAnnotations,
					face
				})]
			});
		}
		/**
		* Send the composed batch into one session.
		*
		* The conversation service is scope-addressed: at the root it has no session
		* and refuses, so the call goes through the session's own scope.
		* @param ctx - the client root context.
		* @param sessionId - the session to send into.
		* @param text - the composed message.
		* @returns whether the Host accepted it.
		*/
		async function deliver(ctx, sessionId, text) {
			const service = ctx.sessions.scope(sessionId)?.get("conversation");
			if (service === void 0) return false;
			try {
				await service.send(text);
				return true;
			} catch {
				return false;
			}
		}
		/** Browser storage, or nothing where reading it throws (privacy mode). */
		function browserStorage() {
			try {
				return globalThis.localStorage;
			} catch {
				return;
			}
		}
		/**
		* Keep the painted marks in step with the queue.
		*
		* `CSS.highlights` colours a text range without touching the element tree, so
		* the conversation keeps rendering exactly as it did. The queue is folded into
		* a fingerprint first: rewriting a sentence must not repaint anything.
		* @param store - the annotation store.
		* @returns a disposer stopping the watch.
		*/
		function watchMarks(store) {
			if (!canHighlight()) return () => {};
			let frame = 0;
			let painted = "";
			const schedule = () => {
				if (frame !== 0) return;
				const run = () => {
					frame = 0;
					painted = repaint(store, painted);
				};
				if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(run);
				else run();
			};
			schedule();
			const stop = store.subscribe(schedule);
			return () => {
				stop();
				clearPaint();
			};
		}
		/**
		* Paint every queued quote that can still be found on the page.
		* @param store - the annotation store.
		* @param painted - the fingerprint the last pass painted.
		* @returns the fingerprint this pass painted.
		*/
		function repaint(store, painted) {
			const quotes = Object.values(store.getSnapshot().sessions).flat().filter((annotation) => annotation.anchor.kind === "quote").map((annotation) => annotation.anchor);
			const fingerprint = JSON.stringify(quotes.map((quote) => [quote.kind === "quote" ? quote.text : "", quote.kind === "quote" ? quote.offset : 0]));
			if (fingerprint === painted) return painted;
			const roots = [...document.querySelectorAll("[data-text-interaction-source]")];
			const ranges = [];
			for (const quote of quotes) {
				if (quote.kind !== "quote") continue;
				for (const root of roots) {
					const found = locate(quote, textOf(root));
					if (found === void 0) continue;
					const range = rangeOfSpan(root, found.start, found.end);
					if (range !== void 0) ranges.push(range);
					break;
				}
			}
			paint(ranges);
			return fingerprint;
		}
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
