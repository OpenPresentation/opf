import type { OpfEditor } from "@openpresentation/opf-editor/workspace";

/** All three layouts share the editor's live thumbnail list, selection and slide actions. */
export function mountNavigation(shell: HTMLElement, editor: OpfEditor, editing: boolean) {
	const byId = (id: string) => document.getElementById(id) as HTMLElement;
	const stage = byId("deck-stage");
	const thumbs = byId("deck-thumbs");
	const overview = byId("deck-overview");
	const toggle = byId("deck-strip");
	const done = byId("deck-done");
	const counter = shell.querySelector<HTMLElement>(".opf-nav-counter");
	const jump = document.createElement("button");
	jump.type = "button";
	jump.className = "deck-jump";
	jump.title = "Jump to slide";
	jump.setAttribute("aria-label", jump.title);
	counter?.before(jump);
	if (counter) jump.append(counter);

	let inlineStrip = editing;
	let desktopStrip = true;
	let opener = overview;
	const current = () => thumbs.querySelector<HTMLElement>('[aria-current="true"]');
	const reveal = () => {
		if (!thumbs.clientWidth) return;
		current()?.scrollIntoView({ block: "nearest", inline: "nearest" });
	};
	const stripAction = byId("deck-menu").querySelector<HTMLElement>('[data-run="strip"]') as HTMLElement;
	const update = () => {
		const sidebar = shell.hasAttribute("data-sidebar");
		const visible = sidebar ? desktopStrip : inlineStrip;
		shell.toggleAttribute("data-strip", visible);
		toggle.setAttribute("aria-pressed", String(visible));
		toggle.title = (visible ? "Hide " : "Show ") + (sidebar ? "slide sidebar" : "filmstrip");
		toggle.setAttribute("aria-label", toggle.title);
		stripAction.textContent = toggle.title;
		reveal();
	};
	toggle.addEventListener("click", () => {
		if (shell.hasAttribute("data-sidebar")) desktopStrip = !desktopStrip;
		else inlineStrip = !inlineStrip;
		update();
	});
	function showOverview(open: boolean) {
		if (open === shell.hasAttribute("data-overview") || (open && !editor.commit())) return;
		shell.toggleAttribute("data-overview", open);
		overview.setAttribute("aria-pressed", String(open));
		if (open) {
			byId("deck-overview-title").textContent = `Slides · ${thumbs.querySelectorAll(".opf-thumbs-item").length}`;
			(current() ?? done).focus({ preventScroll: true });
		} else opener.focus({ preventScroll: true });
		reveal();
	}
	for (const button of [overview, jump]) button.addEventListener("click", () => {
		opener = button;
		showOverview(true);
	});
	done.addEventListener("click", () => showOverview(false));
	thumbs.addEventListener("click", (event) => {
		if (shell.hasAttribute("data-overview") && (event.target as Element).closest(".opf-thumbs-item")) showOverview(false);
	});
	shell.addEventListener("keydown", (event) => {
		if (event.key === "Escape" && shell.hasAttribute("data-overview") && !event.defaultPrevented && !shell.querySelector(".opf-thumbs-menu")) showOverview(false);
	});
	// The editor handles horizontal keys, Home, End and slide management. Supply the other axis in a grid or sidebar.
	thumbs.addEventListener("keydown", (event) => {
		if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
		const item = (event.target as Element).closest<HTMLElement>(".opf-thumbs-item");
		if (!item || !(shell.hasAttribute("data-overview") || shell.hasAttribute("data-sidebar"))) return;
		event.preventDefault();
		const items = [...thumbs.querySelectorAll<HTMLElement>(".opf-thumbs-item")];
		const firstRow = items[0]?.getBoundingClientRect().top;
		const nextRow = items.findIndex(other => other.getBoundingClientRect().top !== firstRow);
		const columns = nextRow < 0 ? items.length : nextRow;
		items[items.indexOf(item) + (event.key === "ArrowDown" ? columns : -columns)]?.focus();
	});
	editor.on("slide", reveal);
	editor.on("change", () => {
		// The editor starts an inline title edit when adding a slide. Restore the canvas before it takes focus.
		if (shell.hasAttribute("data-overview")) showOverview(false);
	});
	new MutationObserver(update).observe(shell, { attributes: true, attributeFilter: ["data-sidebar"] });
	new ResizeObserver(reveal).observe(thumbs);
	update();

	// Touch equivalent of right-click. Cancel the hold when the person scrolls the strip.
	let hold: ReturnType<typeof setTimeout> | undefined;
	let held = false;
	thumbs.addEventListener("pointerdown", event => {
		clearTimeout(hold);
		held = false;
		const item = (event.target as Element).closest<HTMLElement>(".opf-thumbs-item");
		if (event.pointerType !== "touch" || !event.isPrimary || !item) return;
		const { clientX, clientY } = event;
		hold = setTimeout(() => {
			held = true;
			item.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY }));
		}, 500);
	});
	thumbs.addEventListener("click", event => {
		if (held && event.detail) event.stopImmediatePropagation();
		held = false;
	}, true);
	for (const type of ["pointerup", "pointercancel", "pointerleave", "contextmenu"]) {
		thumbs.addEventListener(type, () => clearTimeout(hold));
	}

	// Allow vertical scrolling in the host and leave text edits, links and multitouch to the canvas.
	let start: Touch | undefined;
	stage.addEventListener("touchstart", event => {
		start = event.touches.length === 1 && editor.canvas?.editingPath == null && !(event.target as Element).closest("a,input,textarea,[contenteditable=true]") ? event.touches[0] : undefined;
	}, { passive: true });
	stage.addEventListener("touchcancel", () => { start = undefined; });
	stage.addEventListener("touchend", event => {
		const from = start;
		start = undefined;
		const to = event.changedTouches[0];
		if (!from || !to || from.identifier !== to.identifier || editor.canvas?.editingPath != null) return;
		const dx = to.clientX - from.clientX;
		if (Math.abs(dx) < 40 || Math.abs(dx) < 2 * Math.abs(to.clientY - from.clientY)) return;
		if (event.cancelable) event.preventDefault();
		const next = (dx < 0) !== (getComputedStyle(stage).direction === "rtl");
		shell.querySelector<HTMLButtonElement>(`.opf-nav-button[data-action="${next ? "next" : "previous"}"]`)?.click();
	}, { passive: false });
}
