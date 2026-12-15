/* ------------------------------ 基础组件 ------------------------------ */

    const ICONS = {
      play: "M8 5.5v13l10-6.5z",
      stop: "M7 7h10v10H7z",
      grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
      archive: "M4 5h16v4H4zM6 9v10h12V9M10 13h4",
      gear: "M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19.4 15a7.7 7.7 0 000-6l1.6-1.2-1.8-3.1-2 .8a7.6 7.6 0 00-2.6-1.5L14.2 2h-4.4l-.4 2a7.6 7.6 0 00-2.6 1.5l-2-.8L3 7.8 4.6 9a7.7 7.7 0 000 6L3 16.2l1.8 3.1 2-.8a7.6 7.6 0 002.6 1.5l.4 2h4.4l.4-2a7.6 7.6 0 002.6-1.5l2 .8 1.8-3.1z",
      plus: "M12 5v14M5 12h14",
      trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
      download: "M12 4v11M7 11l5 5 5-5M4 20h16",
      close: "M6 6l12 12M18 6L6 18",
      check: "M4 12l5 5L20 6",
      refresh: "M20 12a8 8 0 11-2.4-5.7M20 4v5h-5",
      alert: "M12 3l9 16H3zM12 9v5M12 17.5v.5",
      spark: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
      key: "M14 7a4 4 0 10-3.5 6H12l1 1v2h2v2h2l2-2v-3l-2-2h-2.5",
      external: "M14 4h6v6M20 4l-8 8M18 14v6H4V6h6",
      chevron: "M9 6l6 6-6 6",
      clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
      coin: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v10M9.5 9.5h5M9.5 14.5h5",
      eye: "M2.5 12s3.7-6.5 9.5-6.5S21.5 12 21.5 12 17.8 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
      eyeOff: "M4 4l16 16M10.6 6.2A10 10 0 0112 6c5.8 0 9.5 6 9.5 6a17 17 0 01-3.4 3.9M6.6 8.2C3.9 10 2.5 12 2.5 12S6.2 18.5 12 18.5c1.2 0 2.4-.2 3.4-.7M9.9 9.9a3 3 0 004.2 4.2",
      expand: "M9 4H4v5M15 4h5v5M15 20h5v-5M9 20H4v-5",
      minus: "M5 12h14",
      grip: "M8 9h8M8 12h8M8 15h8",
      up: "M12 19V5M6 11l6-6 6 6",
      down: "M12 5v14M6 13l6 6 6-6",
      copy: "M9 9h9v9H9zM6 15H4V4h11v2",
      book: "M4 5.5A2.5 2.5 0 016.5 3H20v18H6.5A2.5 2.5 0 014 18.5zM4 17.5h16M8 7h8M8 10.5h5",
      judge: "M12 3v18M5 7h14M8 21h8M7 7l-4 7h8zM17 7l-4 7h8z",
      test: "M9 3h6M10 3v6l-4.5 8A2 2 0 007.3 20h9.4a2 2 0 001.8-3L14 9V3M7 13h10",
    };

    function Icon({ name, size = 15 }) {
      const d = ICONS[name] || ICONS.grid;
      return h(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 24 24",
          fill: name === "play" || name === "grid" || name === "spark" ? "currentColor" : "none",
          stroke: "currentColor",
          strokeWidth: name === "play" || name === "grid" || name === "spark" ? 0 : 1.7,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
          style: { flex: "0 0 auto" },
        },
        h("path", { d }),
      );
    }

    function Btn({ variant = "default", tiny = false, icon, children, ...rest }) {
      const cls = ["ma-btn"];
      if (variant === "primary") cls.push("ma-btn-primary");
      if (variant === "danger") cls.push("ma-btn-danger");
      if (variant === "ghost") cls.push("ma-btn-ghost");
      if (tiny) cls.push("ma-btn-tiny");
      return h("button", { type: "button", ...rest, className: `${cls.join(" ")} ${rest.className || ""}` },
        icon ? h(Icon, { name: icon, size: tiny ? 12 : 14 }) : null,
        children,
      );
    }

    function StatusDot({ status, label }) {
      const text =
        label ||
        ({ running: "作答中", ok: "已完成", error: "失败", aborted: "已中止", pending: "排队" }[status] || status);
      return h("span", { className: "ma-status", "data-s": status }, h("i", { className: "ma-dot" }), text);
    }

    /** 受控但允许中间态的数字输入：失焦或回车才提交，避免每按一个键就发请求。 */
    function PriceInput({ value, onCommit, placeholder = "—", title }) {
      const [draft, setDraft] = useState(value === null || value === undefined ? "" : String(value));
      useEffect(() => {
        setDraft(value === null || value === undefined ? "" : String(value));
      }, [value]);
      const commit = () => {
        const trimmed = String(draft).trim();
        if (!trimmed) {
          if (value !== null) onCommit(null);
          return;
        }
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num < 0) {
          setDraft(value === null || value === undefined ? "" : String(value));
          return;
        }
        if (num !== value) onCommit(num);
      };
      return h("input", {
        value: draft,
        inputMode: "decimal",
        placeholder,
        title,
        onChange: (e) => setDraft(e.target.value),
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        },
      });
    }

    function Empty({ title, children, actions }) {
      return h("div", { className: "ma-empty" },
        h("h3", null, title),
        h("p", null, children),
        actions ? h("div", { className: "ma-actions" }, actions) : null,
      );
    }