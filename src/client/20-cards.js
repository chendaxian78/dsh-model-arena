/* ------------------------------ 题目与选题 ------------------------------ */

    function Composer({ open, onToggle, draft, setDraft, models, selected, setSelected, running, onStart, onStop, onOpenModels, onOpenBank, onSaveCurrent, bankCount, preview }) {
      const enabled = models.filter((m) => m.enabled) || [];
      const groups = [];
      for (const model of enabled) {
        let group = groups.find((g) => g.label === model.providerLabel);
        if (!group) {
          group = { label: model.providerLabel, models: [] };
          groups.push(group);
        }
        group.models.push(model);
      }
      const unpriced = selected
        .map((key) => models.find((m) => m.key === key))
        .filter((m) => m && !m.priced).length;

      const toggle = (key) => {
        const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
        if (draft.judgeKey === key) setDraft({ ...draft, judgeKey: "" });
        setSelected(next);
      };

      if (!open) {
        return h(
          "section",
          { className: "ma-panel ma-composer" },
          h(
            "div",
            { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" } },
            h("span", { className: "ma-tag" }, "本题"),
            h(
              "div",
              {
                style: {
                  flex: "1",
                  minWidth: "200px",
                  color: "#3d4a63",
                  fontSize: "12.5px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                },
                title: draft.question,
              },
              draft.question || "（还没写题目）",
            ),
            h("span", { className: "ma-kv" }, h("span", null, h("b", null, selected.length), " 个模型")),
            h(Btn, { tiny: true, icon: "refresh", onClick: onToggle }, "改题 / 换模型"),
          ),
        );
      }

      return h(
        "section",
        { className: "ma-panel ma-composer" },
        h(
          "div",
          { className: "ma-qhead" },
          h("span", { className: "ma-qlabel" }, "题目"),
          h(
            Btn,
            { tiny: true, variant: "ghost", icon: "book", onClick: onOpenBank, title: "从题库选题，也可以加题" },
            `题库${bankCount ? ` · ${bankCount}` : ""}`,
          ),
          h(
            Btn,
            { tiny: true, variant: "ghost", icon: "plus", disabled: !draft.question.trim(), onClick: onSaveCurrent },
            "存为题目",
          ),
          h("span", { className: "ma-qhint" }, "选题和加题都在题库里；选中题目会填进下面的题目框"),
        ),
        h(
          "div",
          { className: "ma-composer-row" },
          h("textarea", {
            className: "ma-textarea",
            value: draft.question,
            placeholder: "把要考同一道题写在这里：可以是一道数学题、一段代码需求、一份写作任务……\nCtrl / ⌘ + Enter 直接开考。",
            onChange: (e) => setDraft({ ...draft, question: e.target.value }),
            onKeyDown: (e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                onStart();
              }
            },
          }),
          h(
            "div",
            { className: "ma-composer-side" },
            h(
              "div",
              { className: "ma-hint" },
              `${draft.question.length} 字 · 约 ${Math.max(1, Math.round(draft.question.length / 1.6))} tokens / 模型`,
            ),
            running
              ? h(Btn, { variant: "danger", onClick: onStop, icon: "stop" }, "中止本场")
              : h(
                  Btn,
                  { variant: "primary", onClick: onStart, disabled: !draft.question.trim() || !selected.length },
                  h("span", null, "开始考试"),
                  h("small", null, draft.judgeKey ? `${selected.length} 名考生 + 1 评委` : `${selected.length} 名考生并排作答`),
                ),
          ),
        ),
        h(
          "div",
          { className: "ma-picker" },
          h(
            "div",
            { style: { display: "flex", alignItems: "center", gap: "8px" } },
            h("span", { className: "ma-group-label" }, "考生 · 模型（按勾选顺序编号）"),
            h(
              "span",
              { style: { marginLeft: "auto", display: "flex", gap: "6px" } },
              h(Btn, { variant: "ghost", tiny: true, onClick: () => setSelected(enabled.filter((m) => m.priced).slice(0, 4).map((m) => m.key)) }, "选前 4 个"),
              h(Btn, { variant: "ghost", tiny: true, onClick: () => setSelected([]) }, "清空"),
            ),
          ),
          groups.length
            ? groups.map((group) =>
                h(
                  "div",
                  { className: "ma-group", key: group.label },
                  h("span", { className: "ma-group-label" }, group.label),
                  group.models.map((model) => {
                    const at = selected.indexOf(model.key);
                    return h(
                      "button",
                      {
                        type: "button",
                        key: model.key,
                        className: "ma-chip",
                        "data-on": at >= 0 ? "1" : "0",
                        title: `${model.provider}/${model.model}${model.priced ? "" : " · 未定价"}`,
                        onClick: () => toggle(model.key),
                      },
                      h("i"),
                      at >= 0 ? h("span", { className: "ma-chip-no" }, String(at + 1).padStart(2, "0")) : null,
                      model.label,
                      h(
                        "em",
                        { className: model.priced ? "" : "warn" },
                        model.priced ? `¥${model.price.in}/${model.price.out}` : "未定价",
                      ),
                    );
                  }),
                ),
              )
            : h("div", { className: "ma-hint", style: { textAlign: "left" } }, "还没有可用模型，点右上角「模型管理」添加。"),
          unpriced > 0
            ? h(
                "div",
                { className: "ma-banner" },
                h(Icon, { name: "alert", size: 14 }),
                h("span", null, `${unpriced} 个所选模型未定价：token 照常计量，但成本只影响参考分，不影响你排的名次。`),
                h(Btn, { variant: "ghost", tiny: true, onClick: onOpenModels }, "去定价"),
              )
            : null,
        ),
        selected.length
          ? h(
              "div",
              { className: "ma-think" },
              h(
                "div",
                { className: "ma-think-title" },
                "思考强度",
                h("span", null, "每个模型独立设置 · 自动 = 不干预"),
              ),
              h(
                "div",
                { className: "ma-think-grid" },
                selected.map((key, index) => {
                  const model = models.find((m) => m.key === key) || {};
                  return h(
                    "label",
                    { className: "ma-think-item", key },
                    h("em", { className: "ma-think-no" }, String(index + 1).padStart(2, "0")),
                    h("span", { title: model.label }, model.label || key),
                    h(
                      "select",
                      {
                        className: "ma-select",
                        "aria-label": `${model.label || key} 的思考强度`,
                        value: draft.thinking?.[key] || "auto",
                        onChange: (e) =>
                          setDraft({ ...draft, thinking: { ...(draft.thinking || {}), [key]: e.target.value } }),
                      },
                      [["auto", "自动"], ["off", "关"], ["low", "低"], ["medium", "中"], ["high", "高"]].map(([value, label]) =>
                        h("option", { value, key: value }, label),
                      ),
                    ),
                  );
                }),
              ),
            )
          : null,
        h(
          "div",
          { className: "ma-judge-pick" },
          h(
            "div",
            { className: "ma-judge-copy" },
            h("strong", null, "评委（可选，不参赛）"),
            h("small", null, "只评最终结果；你提交人评前，评委分数和排序不会显示。"),
          ),
          h(
            "select",
            {
              className: "ma-select",
              "aria-label": "选择评委模型",
              value: draft.judgeKey || "",
              onChange: (e) => setDraft({ ...draft, judgeKey: e.target.value }),
            },
            h("option", { value: "" }, "不设评委"),
            enabled
              .filter((m) => !selected.includes(m.key))
              .map((m) => h("option", { value: m.key, key: m.key }, `${m.label} · ${m.providerLabel}`)),
          ),
        ),
        h(
          "details",
          { className: "ma-adv-wrap" },
          h(
            "summary",
            {
              style: {
                cursor: "pointer",
                color: "var(--ma-dim)",
                fontSize: "11.5px",
                paddingTop: "9px",
                listStyle: "none",
              },
            },
            "高级参数 ▾",
          ),
          h(
            "div",
            { className: "ma-adv" },
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "温度"),
              h("input", {
                className: "ma-input",
                type: "number",
                min: 0,
                max: 2,
                step: 0.1,
                value: draft.temperature,
                onChange: (e) => setDraft({ ...draft, temperature: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "maxTokens"),
              h("input", {
                className: "ma-input",
                type: "number",
                min: 16,
                max: 200000,
                step: 128,
                value: draft.maxTokens,
                onChange: (e) => setDraft({ ...draft, maxTokens: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "并发"),
              h("input", {
                className: "ma-input",
                type: "number",
                min: 1,
                max: 12,
                value: draft.concurrency,
                onChange: (e) => setDraft({ ...draft, concurrency: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "超时（秒）"),
              h("input", {
                className: "ma-input",
                type: "number",
                min: 5,
                max: 1800,
                step: 10,
                value: draft.timeoutSec,
                onChange: (e) => setDraft({ ...draft, timeoutSec: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field grow" },
              h("label", null, "系统提示（可选，对所有模型一致）"),
              h("input", {
                className: "ma-input wide",
                value: draft.system,
                placeholder: "例：你是资深后端工程师，先给结论再给代码。",
                onChange: (e) => setDraft({ ...draft, system: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field grow" },
              h("label", null, "客观测试命令（可选，答卷写入 answer.md）"),
              h("input", {
                className: "ma-input wide",
                value: draft.testCommand || "",
                placeholder: '例：node -e "const fs=require(\'fs\');..."；只允许 node / python3 / pytest',
                onChange: (e) => setDraft({ ...draft, testCommand: e.target.value }),
              }),
              h("small", { className: "ma-field-note" }, "命令在本机临时目录执行，只跑你信任的题目；失败不会自动改你的名次。"),
            ),
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "场次标题（可选）"),
              h("input", {
                className: "ma-input",
                value: draft.title,
                placeholder: "默认取题目首行",
                onChange: (e) => setDraft({ ...draft, title: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-adv-note" },
              "同一份题目与系统提示原样发给每个模型；温度、maxTokens、超时一致，只有模型与思考强度不同。",
            ),
          ),
        ),
        preview
          ? h(
              "div",
              { className: "ma-banner", style: { borderColor: "rgba(79,109,245,.3)", background: "#eef2ff", color: "#3346c9" } },
              h(Icon, { name: "spark", size: 14 }),
              h("span", null, "预览模式：出题、排名、存档都真跑，但答卷与用量由本地模拟器生成，不会请求任何模型。"),
            )
          : null,
      );
    }

/* ------------------------------ 答卷卡片 ------------------------------ */

    const pad2 = (value) => String(value).padStart(2, "0");

    const THINKING_LABEL = { auto: "自动", off: "关", low: "低", medium: "中", high: "高" };

    function ObjectiveBadge({ objective, compact = false }) {
      if (!objective) return null;
      const label =
        objective.status === "pass"
          ? "测试通过"
          : objective.status === "fail"
            ? "测试未过"
            : objective.status === "error"
              ? "测试异常"
              : objective.status === "invalid"
                ? "命令无效"
                : "测试中";
      const title = objective.error
        ? `${label}：${objective.error}`
        : `${label}${typeof objective.exitCode === "number" ? ` · exit ${objective.exitCode}` : ""}`;
      return h(
        "span",
        { className: "ma-test-badge", "data-s": objective.status, title },
        h(Icon, { name: "test", size: compact ? 10 : 11 }),
        label,
      );
    }

    function ResultCard({ entry, run, tick, no, position, ranked, anon, revealed, showReference, onReveal, onHide, onMaximize }) {
      const running = entry.status === "running" || entry.status === "pending";
      const startedAt = run?.startedAtMs || 0;
      const elapsed = entry.durationMs || (running && startedAt ? tick - startedAt : null);
      const total = tokensOf(entry.usage);
      const hidden = anon && !revealed;
      const title = hidden ? `模型 ${pad2(no)}` : entry.label;
      const subtitle = hidden ? "身份已隐藏 · 阅后揭晓" : `${entry.provider}/${entry.model}`;

      return h(
        "article",
        { className: "ma-card", "data-status": entry.status, "data-rank": position || "" },
        h(
          "div",
          { className: "ma-card-head" },
          h("span", { className: "ma-no", title: `编号 ${pad2(no)}` }, pad2(no)),
          h(
            "div",
            { className: "ma-card-title" },
            h("b", { title }, title),
            h("small", { title: `${entry.provider}/${entry.model}` }, subtitle),
          ),
          position && ranked ? h("span", { className: "ma-pos", "data-r": position }, `#${position}`) : null,
          entry.thinking && entry.thinking !== "auto"
            ? h("span", { className: "ma-think-tag", title: "本场思考强度" }, `思考·${THINKING_LABEL[entry.thinking] || entry.thinking}`)
            : null,
          h(StatusDot, { status: entry.status }),
          h(ObjectiveBadge, { objective: entry.objective }),
        ),
        h(
          "div",
          { className: "ma-card-actions" },
          anon
            ? h(
                "button",
                {
                  type: "button",
                  className: "ma-icon-btn",
                  title: revealed ? "重新隐藏身份" : "揭晓这个模型是谁",
                  onClick: onReveal,
                },
                h(Icon, { name: revealed ? "eyeOff" : "eye", size: 14 }),
              )
            : null,
          h(
            "button",
            { type: "button", className: "ma-icon-btn", title: "最大化看这份答卷", "aria-label": "最大化", onClick: onMaximize },
            h(Icon, { name: "expand", size: 14 }),
          ),
          h(
            "button",
            { type: "button", className: "ma-icon-btn", title: "从并排视图隐藏这个面板", "aria-label": "隐藏面板", onClick: onHide },
            h(Icon, { name: "minus", size: 14 }),
          ),
        ),
        h(
          "div",
          { className: "ma-metrics" },
          h(
            "div",
            { className: "ma-metric", title: "首字延迟：从请求发出到收到第一个 token" },
            h("span", null, "首字"),
            h("b", { className: entry.latencyMs === null ? "muted" : "" }, entry.latencyMs === null ? (running ? "…" : "—") : dur(entry.latencyMs)),
          ),
          h(
            "div",
            { className: "ma-metric", title: "总用时：从发出请求到流结束" },
            h("span", null, "用时"),
            h("b", null, elapsed === null || elapsed === undefined ? "—" : dur(elapsed)),
          ),
          h(
            "div",
            { className: "ma-metric", title: "输入 / 输出 / 合计 tokens" },
            h("span", null, "tokens"),
            h("b", null, total ? count(total) : running ? "…" : "—"),
          ),
          h(
            "div",
            { className: "ma-metric", title: entry.priced === false ? "未定价" : "按单价折算" },
            h("span", null, "花费"),
            h("b", { className: entry.cost === null ? "muted" : "" }, entry.cost === null ? "未定价" : money(entry.cost)),
          ),
        ),
        h(
          "div",
          { className: "ma-answer" },
          entry.reasoning
            ? h(
                "details",
                { className: "ma-reason", open: running },
                h("summary", null, `思考过程 · ${entry.reasoning.length} 字`),
                h("pre", null, entry.reasoning),
              )
            : null,
          entry.status === "error" || entry.status === "aborted"
            ? h("pre", { className: "ma-error" }, entry.error || "调用失败")
            : entry.output
              ? h(RichText, { text: entry.output, streaming: running })
              : running
                ? h(
                    "div",
                    { className: "ma-skel" },
                    h("i", { style: { width: "76%" } }),
                    h("i", { style: { width: "92%" } }),
                    h("i", { style: { width: "64%" } }),
                    h("i", { style: { width: "84%" } }),
                    h("i", { style: { width: "44%" } }),
                  )
                : h("p", { className: "ma-answer-text", style: { color: "var(--ma-dim)" } }, "（空）"),
          entry.usageSource === "estimated" && entry.status === "ok"
            ? h(
                "div",
                { style: { marginTop: "8px", fontSize: "10.5px", color: "var(--ma-warn)" } },
                "提供方没回 usage，上述 token 为估算值（只影响参考分）",
              )
            : null,
        ),
        h(
          "div",
          { className: "ma-card-foot" },
          showReference
            ? h(
                "span",
                { className: "ma-ref", title: "客观参考分：速度 + 成本 + 完整度加权，不含人工判断，也不决定名次" },
                "参考 ",
                h("b", null, entry.score?.auto === null || entry.score?.auto === undefined ? "—" : entry.score.auto),
              )
            : h("span", { className: "ma-ref muted" }, "参考分已隐藏"),
          h(
            "span",
            { style: { marginLeft: "auto", display: "flex", gap: "6px" } },
            entry.throughput ? h("span", { className: "ma-auto" }, h("b", null, entry.throughput.toFixed(1)), " 字/s") : null,
            h(
              Btn,
              {
                tiny: true,
                variant: "ghost",
                icon: "copy",
                disabled: !entry.output,
                onClick: () => {
                  try {
                    navigator.clipboard?.writeText(entry.output || "");
                  } catch {
                    /* 忽略 */
                  }
                },
              },
              "复制",
            ),
          ),
        ),
      );
    }

/* ------------------------------ 手动排名表 ------------------------------ */

    function RankTable({ run, rows, anon, revealedMap, showReference, weights, numbers, ranked, onReveal, onReorder, onMaximize }) {
      const [dragKey, setDragKey] = useState(null);
      const [overIndex, setOverIndex] = useState(-1);
      const canRank = rows.length > 1;
      const usable = weights || {};

      const commit = (keys) => {
        if (typeof onReorder === "function") onReorder(keys);
      };

      const move = (from, to) => {
        if (to < 0 || to >= rows.length || from === to) return;
        const keys = rows.map((row) => row.key);
        const [picked] = keys.splice(from, 1);
        keys.splice(to, 0, picked);
        commit(keys);
      };

      const drop = (target) => {
        if (!dragKey) return;
        const from = rows.findIndex((row) => row.key === dragKey);
        if (from < 0) return;
        const keys = rows.map((row) => row.key);
        const [picked] = keys.splice(from, 1);
        keys.splice(target, 0, picked);
        setDragKey(null);
        setOverIndex(-1);
        commit(keys);
      };

      return h(
        "section",
        { className: "ma-panel ma-rank" },
        h(
          "div",
          { className: "ma-rank-head" },
          h("h2", null, "本场排名", h("span", { className: "ma-rank-hint" }, "拖拽行，名次由你定")),
          h(
            "div",
            { className: "ma-weights" },
            showReference
              ? [
                  ["速度", usable.speed],
                  ["成本", usable.cost],
                  ["完整", usable.completeness],
                ].map(([label, value]) =>
                  h(
                    "span",
                    { className: "ma-weight", key: label },
                    label,
                    " ",
                    h("b", null, Math.round((value ?? 0) * 100)),
                    "%",
                  ),
                )
              : h("span", { className: "ma-weight" }, "参考分已隐藏"),
          ),
        ),
        h(
          "div",
          { className: "ma-table-wrap" },
          h(
            "table",
            { className: "ma-table ma-rank-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                h("th", { style: { width: "34px" } }, ""),
                h("th", { style: { width: "58px" } }, "名次"),
                h("th", { style: { width: "52px" } }, "编号"),
                h("th", null, "模型"),
                h("th", null, "参考分"),
                h("th", null, "首字"),
                h("th", null, "用时"),
                h("th", null, "tokens"),
                h("th", null, "花费"),
                h("th", { style: { width: "104px" } }, "调序 / 揭秘"),
              ),
            ),
            h(
              "tbody",
              null,
              rows.map((entry, index) => {
                const position = index + 1;
                const medalClass = position === 1 ? "g1" : position === 2 ? "g2" : position === 3 ? "g3" : "";
                const hidden = anon && !revealedMap[entry.key];
                const no = numbers?.[entry.key] || index + 1;
                return h(
                  "tr",
                  {
                    key: entry.key,
                    className: "ma-rank-row",
                    draggable: canRank,
                    "data-drag": dragKey === entry.key ? "1" : "0",
                    "data-over": overIndex === index ? "1" : "0",
                    onDragStart: (e) => {
                      setDragKey(entry.key);
                      e.dataTransfer.effectAllowed = "move";
                      try {
                        e.dataTransfer.setData("text/plain", entry.key);
                      } catch {
                        /* 忽略 */
                      }
                    },
                    onDragOver: (e) => {
                      if (!dragKey) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setOverIndex(index);
                    },
                    onDragLeave: () => setOverIndex((prev) => (prev === index ? -1 : prev)),
                    onDrop: (e) => {
                      e.preventDefault();
                      drop(index);
                    },
                    onDragEnd: () => {
                      setDragKey(null);
                      setOverIndex(-1);
                    },
                  },
                  h(
                    "td",
                    { className: "ma-drag-cell", title: canRank ? "拖拽这一行调整名次" : "" },
                    h(Icon, { name: "grip", size: 14 }),
                  ),
                  h(
                    "td",
                    null,
                    ranked
                      ? h("span", { className: `ma-medal ${medalClass}` }, position)
                      : h("span", { className: "ma-medal pending" }, "·"),
                  ),
                  h("td", { className: "num" }, h("span", { className: "ma-no small" }, pad2(no))),
                  h(
                    "td",
                    null,
                    h(
                      "div",
                      { className: "model" },
                      h(
                        "div",
                        { style: { minWidth: 0 } },
                        h("b", null, hidden ? `模型 ${pad2(no)}` : entry.label),
                        h("small", { title: `${entry.provider}/${entry.model}` }, hidden ? "身份已隐藏" : `${entry.provider}/${entry.model}`),
                        entry.objective ? h(ObjectiveBadge, { objective: entry.objective, compact: true }) : null,
                      ),
                    ),
                  ),
                  h(
                    "td",
                    null,
                    showReference
                      ? h("span", { className: "ma-composite" }, entry.score?.auto ?? "—")
                      : h("span", { style: { color: "var(--ma-dim)" } }, "—"),
                  ),
                  h("td", { className: "num" }, entry.latencyMs ? dur(entry.latencyMs) : "—"),
                  h("td", { className: "num" }, dur(entry.durationMs)),
                  h("td", { className: "num" }, count(tokensOf(entry.usage))),
                  h("td", { className: "num" }, money(entry.cost)),
                  h(
                    "td",
                    null,
                    h(
                      "div",
                      { className: "ma-row-tools" },
                      h(
                        "button",
                        { type: "button", className: "ma-icon-btn", title: "上移一位", disabled: index === 0, onClick: () => move(index, index - 1) },
                        h(Icon, { name: "up", size: 12 }),
                      ),
                      h(
                        "button",
                        { type: "button", className: "ma-icon-btn", title: "下移一位", disabled: index === rows.length - 1, onClick: () => move(index, index + 1) },
                        h(Icon, { name: "down", size: 12 }),
                      ),
                      anon
                        ? h(
                            "button",
                            {
                              type: "button",
                              className: "ma-icon-btn",
                              title: revealedMap[entry.key] ? "重新隐藏" : "揭秘",
                              onClick: () => onReveal(entry.key),
                            },
                            h(Icon, { name: revealedMap[entry.key] ? "eyeOff" : "eye", size: 12 }),
                          )
                        : null,
                      h(
                        "button",
                        { type: "button", className: "ma-icon-btn", title: "最大化", onClick: () => onMaximize(entry.key) },
                        h(Icon, { name: "expand", size: 12 }),
                      ),
                    ),
                  ),
                );
              }),
              rows.length === 0
                ? h("tr", null, h("td", { colSpan: 10 }, h("div", { className: "ma-empty" }, "还没有成绩")))
                : null,
            ),
          ),
        ),
        h(
          "p",
          { className: "ma-note" },
          ranked
            ? "名次由你拖拽 / ↑↓ 决定，松手即落档；参考分只作对照，不参与排位。"
            : "尚未手动排名，当前按编号顺序；拖动任意一行即开始计名次。参考分只作对照。",
        ),
      );
    }
/* ------------------------------ 评委席 ------------------------------ */

    function JudgePanel({ run, rows, anon, revealedMap, numbers }) {
      const judge = run?.judge;
      if (!judge || judge.sealed !== false) return null;
      const result = judge.result || null;
      const byKey = new Map((result?.entries || []).map((e) => [e.key, e]));
      const judgeRank = new Map((result?.order || []).map((key, index) => [key, index + 1]));
      const humanRank = new Map((rows || []).map((entry, index) => [entry.key, index + 1]));
      const topHuman = (rows || []).find((entry) => humanRank.get(entry.key) === 1) || null;
      const topJudge = (result?.order || [])[0] || null;
      const topMatch = Boolean(topHuman && topJudge && topHuman.key === topJudge);
      const nameOf = (entry) => {
        if (!entry) return "—";
        const hidden = anon && !revealedMap?.[entry.key];
        return hidden ? `模型 ${pad2(numbers?.[entry.key] || 0)}` : entry.label;
      };
      const confidence = { high: "高", medium: "中", low: "低" }[result?.confidence] || "中";

      return h(
        "section",
        { className: "ma-panel ma-judge-panel" },
        h(
          "div",
          { className: "ma-judge-head" },
          h("span", { className: "ma-judge-icon" }, h(Icon, { name: "judge", size: 16 })),
          h("h2", null, "评委席", h("span", { className: "ma-judge-ref" }, "参考，不改名次")),
          h(
            "div",
            { className: "ma-judge-meta" },
            h("span", null, judge.label || judge.key),
            h("span", null, `置信 ${confidence}`),
            typeof judge.cost === "number" ? h("span", null, `评委成本 ${money(judge.cost)}`) : null,
            h("span", null, judge.usage ? `${count(tokensOf(judge.usage))} tokens` : "—"),
          ),
        ),
        judge.status !== "done"
          ? h(
              "div",
              { className: "ma-judge-error" },
              h(Icon, { name: "alert", size: 14 }),
              h("span", null, `评委未完成：${judge.error || judge.status}`),
            )
          : h(
              "div",
              { className: "ma-judge-body" },
              h(
                "div",
                { className: "ma-judge-summary" },
                h("p", null, result?.summary || "（评委没有写总评）"),
                h(
                  "div",
                  { className: "ma-judge-flags" },
                  h("span", { className: "ma-judge-flag", "data-ok": topMatch ? "1" : "0" }, topMatch ? "评委第一与你一致" : "评委第一与你不同"),
                  h("span", { className: "ma-judge-flag" }, `你的人评第一：${nameOf(topHuman)}`),
                  h("span", { className: "ma-judge-flag" }, `评委第一：${nameOf((rows || []).find((e) => e.key === topJudge))}`),
                ),
              ),
              h(
                "div",
                { className: "ma-table-wrap" },
                h(
                  "table",
                  { className: "ma-table ma-judge-table" },
                  h(
                    "thead",
                    null,
                    h(
                      "tr",
                      null,
                      h("th", null, "考生"),
                      h("th", { style: { width: "72px" } }, "你的人评"),
                      h("th", { style: { width: "72px" } }, "评委排序"),
                      h("th", { style: { width: "72px" } }, "评委分"),
                      h("th", { style: { width: "82px" } }, "客观测试"),
                      h("th", null, "评委评语"),
                    ),
                  ),
                  h(
                    "tbody",
                    null,
                    (rows || []).map((entry) => {
                      const judged = byKey.get(entry.key) || null;
                      const hRank = humanRank.get(entry.key) || null;
                      const jRank = judgeRank.get(entry.key) || null;
                      return h(
                        "tr",
                        { key: entry.key },
                        h(
                          "td",
                          null,
                          h(
                            "div",
                            { className: "model" },
                            h(
                              "div",
                              { style: { minWidth: 0 } },
                              h("b", null, nameOf(entry)),
                              h("small", null, `${entry.provider}/${entry.model}`),
                            ),
                          ),
                        ),
                        h("td", { className: "num" }, h("span", { className: "ma-judge-rank" }, hRank ? `#${hRank}` : "—")),
                        h("td", { className: "num" }, h("span", { className: "ma-judge-rank judge" }, jRank ? `#${jRank}` : "—")),
                        h("td", { className: "num" }, h("b", { className: "ma-judge-score" }, judged?.total ?? "—")),
                        h("td", null, h(ObjectiveBadge, { objective: entry.objective, compact: true })),
                        h(
                          "td",
                          { className: "ma-judge-comment", title: judged?.comment || "" },
                          judged?.comment || "—",
                          judged?.risks ? h("small", null, `风险：${judged.risks}`) : null,
                        ),
                      );
                    }),
                  ),
                ),
              ),
              h(
                "p",
                { className: "ma-judge-note" },
                "评委只看到匿名最终答卷与客观测试，不看模型身份、用时、花费，也不看你的排名；评委结果不计入冠军、胜场和跨场总榜。",
              ),
            ),
      );
    }

/* ------------------------------ 单卡最大化 ------------------------------ */

    function FocusPanel({ entry, no, position, ranked, anon, revealed, showReference, total, onReveal, onPrev, onNext, hasPrev, hasNext, onClose }) {
      const hidden = anon && !revealed;
      const running = entry.status === "running" || entry.status === "pending";

      useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
          document.body.style.overflow = previous;
        };
      }, []);
      return h(
        "section",
        { className: "ma-panel ma-focus" },
        h(
          "div",
          { className: "ma-focus-head" },
          h("span", { className: "ma-no" }, pad2(no)),
          h(
            "div",
            { className: "ma-card-title" },
            h("b", null, hidden ? `模型 ${pad2(no)}` : entry.label),
            h("small", null, hidden ? "身份已隐藏 · 阅后揭晓" : `${entry.provider}/${entry.model}`),
          ),
          position && ranked ? h("span", { className: "ma-pos", "data-r": position }, `#${position}`) : null,
          entry.thinking && entry.thinking !== "auto"
            ? h("span", { className: "ma-think-tag" }, `思考·${THINKING_LABEL[entry.thinking] || entry.thinking}`)
            : null,
          h(StatusDot, { status: entry.status }),
          h(ObjectiveBadge, { objective: entry.objective }),
          h(
            "div",
            { className: "ma-focus-nav" },
            anon
              ? h(
                  Btn,
                  { tiny: true, variant: "ghost", icon: revealed ? "eyeOff" : "eye", onClick: onReveal },
                  revealed ? "匿名" : "揭秘",
                )
              : null,
            h(Btn, { tiny: true, variant: "ghost", icon: "up", disabled: !hasPrev, onClick: onPrev }, "上一个"),
            h(Btn, { tiny: true, variant: "ghost", icon: "down", disabled: !hasNext, onClick: onNext }, "下一个"),
            h(Btn, { tiny: true, icon: "close", onClick: onClose }, "退出"),
          ),
        ),
        h(
          "div",
          { className: "ma-metrics" },
          h('div', { className: "ma-metric" }, h("span", null, "首字"), h("b", null, entry.latencyMs === null ? (running ? "…" : "—") : dur(entry.latencyMs))),
          h('div', { className: "ma-metric" }, h("span", null, "用时"), h("b", null, dur(entry.durationMs))),
          h('div', { className: "ma-metric" }, h("span", null, "tokens"), h("b", null, total ? count(total) : "—")),
          h(
            'div',
            { className: "ma-metric" },
            h("span", null, "花费"),
            h("b", { className: entry.cost === null ? "muted" : "" }, entry.cost === null ? "未定价" : money(entry.cost)),
          ),
        ),
        h(
          "div",
          { className: "ma-focus-body" },
          entry.reasoning
            ? h(
                "details",
                { className: "ma-reason", open: running },
                h("summary", null, `思考过程 · ${entry.reasoning.length} 字`),
                h("pre", null, entry.reasoning),
              )
            : null,
          entry.status === "error" || entry.status === "aborted"
            ? h("pre", { className: "ma-error" }, entry.error || "调用失败")
            : entry.output
              ? h(RichText, { text: entry.output, streaming: running })
              : running
                ? h("div", { className: "ma-skel" }, h("i", { style: { width: "72%" } }), h("i", { style: { width: "90%" } }), h("i", { style: { width: "58%" } }))
                : h("p", { className: "ma-answer-text", style: { color: "var(--ma-dim)" } }, "（空）"),
        ),
        h(
          "div",
          { className: "ma-card-foot" },
          showReference
            ? h("span", { className: "ma-ref" }, "参考 ", h("b", null, entry.score?.auto ?? "—"))
            : h("span", { className: "ma-ref muted" }, "参考分已隐藏"),
          entry.throughput ? h("span", { className: "ma-auto" }, h("b", null, entry.throughput.toFixed(1)), " 字/s") : null,
          h(
            "span",
            { style: { marginLeft: "auto" } },
            h(
              Btn,
              {
                tiny: true,
                variant: "ghost",
                icon: "copy",
                disabled: !entry.output,
                onClick: () => {
                  try {
                    navigator.clipboard?.writeText(entry.output || "");
                  } catch {
                    /* 忽略 */
                  }
                },
              },
              "复制完整答卷",
            ),
          ),
        ),
      );
    }
