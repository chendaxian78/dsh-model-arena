/* ------------------------------ 存档抽屉 ------------------------------ */

    function ArchiveDrawer({ archived, leaderboard, onOpen, onDelete, onExport, onClose }) {
      const [tab, setTab] = useState("runs");
      return h(
        "div",
        { className: "ma-scrim", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          "aside",
          { className: "ma-drawer", role: "dialog", "aria-label": "存档与总榜" },
          h(
            "div",
            { className: "ma-drawer-head" },
            h("h2", null, "存档 · 总榜"),
            h("span", { className: "ma-tag" }, `${archived.length} 场`),
            h(Btn, { variant: "ghost", tiny: true, icon: "close", onClick: onClose }),
          ),
          h(
            "div",
            { className: "ma-drawer-body" },
            h(
              "div",
              { className: "ma-tabs" },
              h("button", { type: "button", className: "ma-tab", "data-on": tab === "runs" ? "1" : "0", onClick: () => setTab("runs") }, "本机存档"),
              h("button", { type: "button", className: "ma-tab", "data-on": tab === "board" ? "1" : "0", onClick: () => setTab("board") }, "跨场总榜"),
            ),
            tab === "runs"
              ? archived.length
                ? archived.map((run) =>
                    h(
                      "div",
                      { className: "ma-run-row", key: run.id },
                      h(
                        "div",
                        { className: "ma-run-top" },
                        h("b", { title: run.title }, run.title || "未命名"),
                        h("span", null, clock(run.startedAt)),
                      ),
                      h(
                        "div",
                        { className: "ma-run-meta" },
                        run.champion
                          ? h("span", null, "冠军 ", h("b", null, run.champion.label), run.champion.composite !== null ? `（${run.champion.composite}）` : "")
                          : h("span", null, "无有效名次"),
                        h("span", null, "· ", h("b", null, run.modelCount), " 模型", run.failedCount ? `（${run.failedCount} 失败）` : ""),
                        h("span", null, "· ", h("b", null, count(run.totals?.tokens)), " tokens"),
                        h("span", null, "· ", h("b", null, money(run.totals?.cost))),
                        run.judge
                          ? h("span", null, "· 评委", h("b", null, run.judge.sealed ? "封存" : "已揭晓"))
                          : null,
                      ),
                      h(
                        "div",
                        { className: "ma-run-actions" },
                        h(Btn, { tiny: true, onClick: () => onOpen(run.id) }, "查看答卷"),
                        h(Btn, { tiny: true, variant: "ghost", onClick: () => onExport(run.id, "md") }, "导出 MD"),
                        h(Btn, { tiny: true, variant: "ghost", onClick: () => onExport(run.id, "csv") }, "导出 CSV"),
                        h(
                          Btn,
                          { tiny: true, variant: "danger", icon: "trash", onClick: () => onDelete(run.id) },
                          "删除",
                        ),
                      ),
                    ),
                  )
                : h(Empty, { title: "还没有存档" }, "每场考试结束后会自动落档到本机，最近 200 场。")
              : leaderboard.length
                ? h(
                    "div",
                    { className: "ma-table-wrap" },
                    h(
                      "table",
                      { className: "ma-table", style: { minWidth: "0", fontSize: "11.5px" } },
                      h(
                        "thead",
                        null,
                        h(
                          "tr",
                          null,
                          h("th", null, "#"),
                          h("th", null, "模型"),
                          h("th", null, "冠军"),
                          h("th", null, "场次"),
                          h("th", null, "胜率"),
                          h("th", null, "均分"),
                          h("th", null, "均成本"),
                        ),
                      ),
                      h(
                        "tbody",
                        null,
                        leaderboard.map((row, index) =>
                          h(
                            "tr",
                            { key: row.key },
                            h("td", null, h("span", { className: `ma-medal ${index === 0 ? "g1" : index === 1 ? "g2" : index === 2 ? "g3" : ""}` }, index + 1)),
                            h(
                              "td",
                              null,
                              h("b", { style: { fontSize: "12px" } }, row.label),
                              h(
                                "div",
                                {
                                  title: `${row.provider}/${row.model}`,
                                  style: {
                                    color: "var(--ma-dim)",
                                    fontSize: "9.5px",
                                    fontFamily: "var(--ma-mono)",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    maxWidth: "168px",
                                  },
                                },
                                `${row.provider}/${row.model}`,
                              ),
                            ),
                            h("td", { className: "num" }, row.wins),
                            h("td", { className: "num" }, row.runs),
                            h("td", { className: "num" }, `${row.winRate}%`),
                            h("td", { className: "num" }, row.avgComposite ?? "—"),
                            h("td", { className: "num" }, money(row.avgCost)),
                          ),
                        ),
                      ),
                    ),
                    h(
                      "p",
                      { className: "ma-note", style: { padding: "10px 0 0" } },
                      "按你手动排出的名次折算胜场（第 1 名记 1 胜），再按参考均分排；只统计已结束的场次。改权重不回算历史分。",
                    ),
                  )
                : h(Empty, { title: "总榜还是空的" }, "跑够几场之后，这里会按你排出的胜场与参考均分排长期名次。"),
          ),
        ),
      );
    }

/* ------------------------------ 模型管理 ------------------------------ */

    function Switch({ on, onClick, title }) {
      return h("button", {
        type: "button",
        className: "ma-switch",
        "data-on": on ? "1" : "0",
        "aria-pressed": on ? "true" : "false",
        title: title || (on ? "已启用" : "已停用"),
        onClick,
      });
    }

    function ModelsModal({ models, hasLlm, busy, onToggle, onPrice, onAdd, onDelete, onTest, onClose }) {
      const [tab, setTab] = useState("dsh");
      const [form, setForm] = useState({ label: "", provider: "", baseUrl: "", model: "", apiKey: "", priceIn: "", priceOut: "" });
      const dshModels = models.filter((m) => m.source === "dsh");
      const customModels = models.filter((m) => m.source === "custom");

      const submit = async () => {
        if (!form.baseUrl.trim() || !form.model.trim()) return;
        const ok = await onAdd({
          label: form.label,
          provider: form.provider,
          baseUrl: form.baseUrl,
          model: form.model,
          apiKey: form.apiKey,
          price: {
            in: form.priceIn === "" ? null : Number(form.priceIn),
            out: form.priceOut === "" ? null : Number(form.priceOut),
          },
        });
        if (ok) setForm({ label: "", provider: "", baseUrl: "", model: "", apiKey: "", priceIn: "", priceOut: "" });
      };

      const row = (model) =>
        h(
          "div",
          { className: "ma-rowline", key: model.key },
          h(Switch, { on: model.enabled, onClick: () => onToggle(model) }),
          h(
            "div",
            { className: "grow" },
            h("b", null, model.label),
            h("small", { title: `${model.provider}/${model.model}` }, `${model.providerLabel} · ${model.model}${model.endpoint ? ` · ${model.endpoint}` : ""}`),
          ),
          model.source === "custom" && !model.hasKey
            ? h("span", { className: "ma-tag", style: { color: "var(--ma-warn)", borderColor: "rgba(246,198,103,.35)" } }, "无 Key")
            : null,
          h(
            "div",
            { className: "ma-price", title: "单价：元 / 百万 token（留空 = 未定价，成本不参与排名）" },
            h("span", { className: "ma-price-tag" }, "入"),
            h(PriceInput, { value: model.price?.in ?? null, onCommit: (v) => onPrice(model, "in", v), title: "输入价 / 百万 token" }),
            h("span", { className: "ma-price-tag" }, "出"),
            h(PriceInput, { value: model.price?.out ?? null, onCommit: (v) => onPrice(model, "out", v), title: "输出价 / 百万 token" }),
            h("span", { className: "ma-price-tag" }, "元/M"),
          ),
          model.source === "custom"
            ? h(
                "div",
                { style: { display: "flex", gap: "6px" } },
                h(Btn, { tiny: true, variant: "ghost", icon: "refresh", disabled: busy === model.key, onClick: () => onTest(model) }, "测试"),
                h(Btn, { tiny: true, variant: "ghost", icon: "trash", onClick: () => onDelete(model) }),
              )
            : h(Btn, { tiny: true, variant: "ghost", icon: "refresh", disabled: busy === model.key, onClick: () => onTest(model) }, "测试"),
        );

      return h(
        "div",
        { className: "ma-modal-scrim", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          "div",
          { className: "ma-modal", role: "dialog", "aria-label": "模型管理" },
          h(
            "div",
            { className: "ma-modal-head" },
            h("h2", null, "模型管理"),
            h("span", { className: "ma-tag" }, `${models.length} 个`),
            h(Btn, { variant: "ghost", tiny: true, icon: "close", onClick: onClose }),
          ),
          h(
            "div",
            { className: "ma-modal-body" },
            h(
              "div",
              { className: "ma-tabs" },
              h("button", { type: "button", className: "ma-tab", "data-on": tab === "dsh" ? "1" : "0", onClick: () => setTab("dsh") }, `DSH 已有模型 · ${dshModels.length}`),
              h("button", { type: "button", className: "ma-tab", "data-on": tab === "custom" ? "1" : "0", onClick: () => setTab("custom") }, `自定义端点 · ${customModels.length}`),
            ),
            tab === "dsh"
              ? h(
                  "div",
                  null,
                  hasLlm
                    ? null
                    : h(
                        "div",
                        { className: "ma-banner", style: { marginBottom: "10px" } },
                        h(Icon, { name: "alert", size: 14 }),
                        h("span", null, "当前 profile 没有可用的模型服务（llm）。去 DSH 设置里加 provider，或直接用右边的自定义端点。"),
                      ),
                  dshModels.length
                    ? dshModels.map(row)
                    : h(Empty, { title: "DSH 侧还没有模型" }, "在 DSH 设置 → 模型里配好服务商后，这里会自动出现；也可以切到「自定义端点」直接填 baseUrl。"),
                  h(
                    "p",
                    { className: "ma-note", style: { padding: "10px 0 0" } },
                    "单价只用于本页折算成本，不会改变 DSH 的计费；留空即视为未定价，该模型的成本不参与排名。",
                  ),
                )
              : h(
                  "div",
                  null,
                  h(
                    "div",
                    { className: "ma-form-grid" },
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "显示名"),
                      h("input", { className: "ma-input", value: form.label, placeholder: "例：自建 Qwen3-32B", onChange: (e) => setForm({ ...form, label: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "提供方标签"),
                      h("input", { className: "ma-input", value: form.provider, placeholder: "例：内网 vLLM", onChange: (e) => setForm({ ...form, provider: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "模型 ID"),
                      h("input", { className: "ma-input", value: form.model, placeholder: "qwen3-32b", onChange: (e) => setForm({ ...form, model: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "输入价 ¥/M（可空）"),
                      h("input", { className: "ma-input", value: form.priceIn, inputMode: "decimal", placeholder: "2", onChange: (e) => setForm({ ...form, priceIn: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "输出价 ¥/M（可空）"),
                      h("input", { className: "ma-input", value: form.priceOut, inputMode: "decimal", placeholder: "8", onChange: (e) => setForm({ ...form, priceOut: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field grow" },
                      h("label", null, "Base URL（OpenAI 兼容；可写 …/v1 或完整 …/chat/completions）"),
                      h("input", { className: "ma-input wide", value: form.baseUrl, placeholder: "https://api.deepseek.com/v1", onChange: (e) => setForm({ ...form, baseUrl: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field grow" },
                      h("label", null, "API Key（明文存本机，只在本机使用）"),
                      h("input", { className: "ma-input wide", type: "password", value: form.apiKey, placeholder: "sk-…（本地 Ollama 可留空）", onChange: (e) => setForm({ ...form, apiKey: e.target.value }) }),
                    ),
                  ),
                  h(
                    "div",
                    { style: { display: "flex", gap: "8px", marginBottom: "14px" } },
                    h(Btn, { variant: "primary", icon: "plus", onClick: submit, disabled: !form.baseUrl.trim() || !form.model.trim() }, "添加并立即可用"),
                    h(
                      Btn,
                      {
                        variant: "ghost",
                        onClick: () =>
                          setForm({ label: "本地 Ollama", provider: "本机", baseUrl: "http://127.0.0.1:11434/v1", model: "qwen2.5:7b", apiKey: "", priceIn: "0", priceOut: "0" }),
                      },
                      "填入本地 Ollama 示例",
                    ),
                  ),
                  h("div", { className: "ma-section-title" }, "已添加"),
                  customModels.length
                    ? customModels.map(row)
                    : h(Empty, { title: "还没有自定义端点" }, "填好 baseUrl 与模型 ID 就能用，不需要重启 DSH；Key 只保存在本机 arena.json。"),
                ),
          ),
        ),
      );
    }

/* ------------------------------ 设置 ------------------------------ */

    const bankCat = (question) => {
      const text = `${question.type || ""} ${question.title || ""}`;
      if (/3D|Three|WebGPU|体素/i.test(text)) return "3D";
      if (/SVG/i.test(text)) return "SVG";
      if (/网站|前后端|官网/i.test(text)) return "网站";
      if (/游戏/i.test(text)) return "游戏";
      return "动画";
    };

    const BANK_CATS = [
      ["all", "全部"],
      ["3D", "3D"],
      ["网站", "网站"],
      ["SVG", "SVG"],
      ["动画", "动画"],
      ["游戏", "游戏"],
      ["mine", "我的"],
    ];

    function BankModal({ bank, busy, seed, onPick, onAdd, onDelete, onClose }) {
      const [query, setQuery] = useState("");
      const [filter, setFilter] = useState("all");
      const [error, setError] = useState("");
      const [saving, setSaving] = useState(false);
      const [form, setForm] = useState(
        seed
          ? { title: String(seed).split("\n")[0].slice(0, 40), type: "自定义", prompt: seed, testCommand: "" }
          : null,
      );

      useEffect(() => {
        const onKey = (e) => {
          if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [onClose]);

      const questions = bank?.questions || [];
      const keyword = query.trim().toLowerCase();
      const list = questions.filter((q) => {
        const cat = q.source === "custom" ? "mine" : bankCat(q);
        if (filter !== "all" && cat !== filter) return false;
        if (!keyword) return true;
        return `${q.title} ${q.type} ${q.prompt}`.toLowerCase().includes(keyword);
      });

      const submit = async () => {
        if (!form.title.trim() || !form.prompt.trim()) {
          setError("标题和题面都要填。");
          return;
        }
        setSaving(true);
        setError("");
        const result = await onAdd({ title: form.title, type: form.type, prompt: form.prompt, testCommand: form.testCommand || "" });
        setSaving(false);
        if (result?.ok) {
          setForm(null);
        } else {
          setError(result?.error || "保存失败");
        }
      };

      return h(
        "div",
        { className: "ma-modal-scrim", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          "div",
          { className: "ma-modal ma-bank", role: "dialog", "aria-label": "题库" },
          h(
            "div",
            { className: "ma-modal-head" },
            h("h2", null, "题库"),
            h("span", { className: "ma-tag" }, `${bank?.total ?? "…"} 道`),
            bank ? h("span", { className: "ma-tag" }, `内置 ${bank.builtin} · 自建 ${bank.custom}`) : null,
            h(Btn, { variant: "ghost", tiny: true, icon: "close", onClick: onClose }),
          ),
          h(
            "div",
            { className: "ma-modal-body" },
            h(
              "div",
              { className: "ma-bank-tools" },
              h("input", {
                className: "ma-input",
                placeholder: "搜题目、类型或题面关键词",
                value: query,
                onChange: (e) => setQuery(e.target.value),
              }),
              h(
                Btn,
                { tiny: true, variant: form ? "ghost" : "primary", icon: form ? "close" : "plus", onClick: () => {
                  setError("");
                  setForm(form ? null : { title: "", type: "", prompt: "", testCommand: "" });
                } },
                form ? "收起" : "新增题目",
              ),
            ),
            h(
              "div",
              { className: "ma-qfilter" },
              BANK_CATS.map(([value, label]) =>
                h(
                  "button",
                  {
                    type: "button",
                    key: value,
                    className: "ma-qchip",
                    "data-on": filter === value ? "1" : "0",
                    onClick: () => setFilter(value),
                  },
                  label,
                  value === "all"
                    ? h("em", null, questions.length)
                    : value === "mine"
                      ? h("em", null, questions.filter((q) => q.source === "custom").length)
                      : null,
                ),
              ),
            ),
            form
              ? h(
                  "div",
                  { className: "ma-qform" },
                  h(
                    "div",
                    { className: "ma-form-grid" },
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "标题"),
                      h("input", {
                        className: "ma-input",
                        value: form.title,
                        placeholder: "例：用三句话解释 CAP",
                        onChange: (e) => setForm({ ...form, title: e.target.value }),
                      }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "类型"),
                      h("input", {
                        className: "ma-input",
                        value: form.type,
                        placeholder: "3D / 网站 / SVG / 问答",
                        onChange: (e) => setForm({ ...form, type: e.target.value }),
                      }),
                    ),
                    h(
                      "div",
                      { className: "ma-field", style: { gridColumn: "1/-1" } },
                      h("label", null, "题面（会原样发给每个模型）"),
                      h("textarea", {
                        className: "ma-input ma-qform-text",
                        value: form.prompt,
                        placeholder: "把完整题目贴在这里，支持多行。",
                        onChange: (e) => setForm({ ...form, prompt: e.target.value }),
                      }),
                    ),
                    h(
                      "div",
                      { className: "ma-field", style: { gridColumn: "1/-1" } },
                      h("label", null, "客观测试命令（可选）"),
                      h("input", {
                        className: "ma-input",
                        value: form.testCommand || "",
                        placeholder: '例：node -e "const fs=require(\'fs\');..."；答卷会写成 answer.md',
                        onChange: (e) => setForm({ ...form, testCommand: e.target.value }),
                      }),
                    ),
                  ),
                  error ? h("div", { className: "ma-form-error" }, error) : null,
                  h(
                    "div",
                    { className: "ma-qform-foot" },
                    h("span", { className: "ma-hint" }, `${form.prompt.length} 字`),
                    h(Btn, { tiny: true, variant: "ghost", onClick: () => setForm(null) }, "取消"),
                    h(Btn, { tiny: true, variant: "primary", disabled: saving, onClick: submit }, saving ? "保存中…" : "保存到题库"),
                  ),
                )
              : null,
            !bank && busy
              ? h("div", { className: "ma-qempty" }, "题库加载中…")
              : list.length
                ? h(
                    "div",
                    { className: "ma-qlist" },
                    list.map((q) =>
                      h(
                        "div",
                        {
                          className: "ma-qrow",
                          key: q.id,
                          role: "button",
                          tabIndex: 0,
                          title: "用这道题",
                          onClick: () => onPick(q),
                          onKeyDown: (e) => {
                            if (e.key === "Enter" || e.key === " ") onPick(q);
                          },
                        },
                        h("span", { className: "ma-qno" }, q.source === "custom" ? "自建" : String(q.no || "").padStart(2, "0")),
                        h(
                          "div",
                          { className: "ma-qmain" },
                          h("b", null, q.title),
                          h("small", null, `${q.type || "未分类"}${q.date ? ` · ${q.date}` : ""} · ${q.prompt.length} 字${q.testCommand ? " · 含测试" : ""}`),
                        ),
                        q.source === "custom"
                          ? h(
                              Btn,
                              {
                                tiny: true,
                                variant: "ghost",
                                icon: "trash",
                                title: "删除这道自建题",
                                onClick: (e) => {
                                  e.stopPropagation();
                                  onDelete(q);
                                },
                              },
                            )
                          : h("span", { className: "ma-quse" }, "用这道 →"),
                      ),
                    ),
                  )
                : h("div", { className: "ma-qempty" }, bank ? "没有匹配的题目，换个关键词或自己加一道。" : "题库没加载出来，稍后再试。"),
          ),
          h(
            "div",
            { className: "ma-qfoot" },
            h("span", null, "选中题目会填进题目框；考生仍在出题区勾选。"),
            h(Btn, { tiny: true, variant: "ghost", onClick: onClose }, "关闭"),
          ),
        ),
      );
    }

    function SettingsModal({ settings, onSave, onClose, storage }) {
      const [draft, setDraft] = useState({
        weights: { ...settings.weights },
        maxTokens: settings.maxTokens,
        temperature: settings.temperature,
        concurrency: settings.concurrency,
        timeoutSec: Math.round((settings.timeoutMs || 180000) / 1000),
        defaultAnonymous: settings.defaultAnonymous !== false,
        showReference: settings.showReference !== false,
      });
      const [saving, setSaving] = useState(false);
      const weightKeys = [
        ["speed", "速度"],
        ["cost", "成本"],
        ["completeness", "完整度"],
      ];
      const sum = weightKeys.reduce((acc, [key]) => acc + Number(draft.weights[key] || 0), 0);

      const save = async () => {
        setSaving(true);
        try {
          await onSave({
            weights: draft.weights,
            maxTokens: Number(draft.maxTokens),
            temperature: Number(draft.temperature),
            concurrency: Number(draft.concurrency),
            timeoutMs: Number(draft.timeoutSec) * 1000,
            defaultAnonymous: draft.defaultAnonymous,
            showReference: draft.showReference,
          });
        } finally {
          setSaving(false);
        }
      };

      return h(
        "div",
        { className: "ma-modal-scrim", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          "div",
          { className: "ma-modal", role: "dialog", "aria-label": "擂台设置", style: { width: "min(620px,96vw)" } },
          h(
            "div",
            { className: "ma-modal-head" },
            h("h2", null, "擂台设置"),
            h(Btn, { variant: "ghost", tiny: true, icon: "close", onClick: onClose }),
          ),
          h(
            "div",
            { className: "ma-modal-body" },
            h("div", { className: "ma-section-title" }, "参考分权重（只影响参考分，不决定名次）"),
            weightKeys.map(([key, label]) =>
              h(
                "div",
                { key, style: { display: "flex", alignItems: "center", gap: "12px", marginBottom: "10px" } },
                h("span", { style: { width: "70px", fontSize: "11.5px", color: "var(--ma-muted)" } }, label),
                h("input", {
                  className: "ma-slider",
                  type: "range",
                  min: 0,
                  max: 100,
                  step: 5,
                  value: Math.round((draft.weights[key] || 0) * 100),
                  style: { "--fill": `${Math.round((draft.weights[key] || 0) * 100)}%` },
                  onChange: (e) => setDraft({ ...draft, weights: { ...draft.weights, [key]: Number(e.target.value) / 100 } }),
                }),
                h("span", { className: "ma-score-val" }, Math.round((draft.weights[key] || 0) * 100)),
              ),
            ),
            h(
              "p",
              { className: "ma-note", style: { padding: "2px 0 8px" } },
              `当前合计 ${Math.round(sum * 100)}%；实际计算时按可用指标归一。名次始终由你在排名表里拖拽决定，参考分不参与排位。`,
            ),
            h("div", { className: "ma-section-title" }, "阅卷方式"),
            h(
              "div",
              { className: "ma-switch-row" },
              h(
                "div",
                { className: "ma-switch-copy" },
                h("b", null, "新场次默认盲评"),
                h("span", null, "模型先按编号隐藏身份，看完答卷再逐个揭秘；随时可在本场顶部关掉。"),
              ),
              h("button", {
                type: "button",
                className: "ma-switch",
                "data-on": draft.defaultAnonymous ? "1" : "0",
                "aria-label": "默认盲评",
                onClick: () => setDraft({ ...draft, defaultAnonymous: !draft.defaultAnonymous }),
              }),
            ),
            h(
              "div",
              { className: "ma-switch-row" },
              h(
                "div",
                { className: "ma-switch-copy" },
                h("b", null, "显示参考分"),
                h("span", null, "在卡片与排名表里展示速度 / 成本 / 完整度的客观折算分；关掉后只看你的名次。"),
              ),
              h("button", {
                type: "button",
                className: "ma-switch",
                "data-on": draft.showReference ? "1" : "0",
                "aria-label": "显示参考分",
                onClick: () => setDraft({ ...draft, showReference: !draft.showReference }),
              }),
            ),
            h("div", { className: "ma-section-title" }, "默认参数"),
            h(
              "div",
              { className: "ma-form-grid" },
              h("div", { className: "ma-field" }, h("label", null, "温度"), h("input", { className: "ma-input", type: "number", min: 0, max: 2, step: 0.1, value: draft.temperature, onChange: (e) => setDraft({ ...draft, temperature: e.target.value }) })),
              h("div", { className: "ma-field" }, h("label", null, "maxTokens"), h("input", { className: "ma-input", type: "number", min: 16, max: 200000, value: draft.maxTokens, onChange: (e) => setDraft({ ...draft, maxTokens: e.target.value }) })),
              h("div", { className: "ma-field" }, h("label", null, "并发"), h("input", { className: "ma-input", type: "number", min: 1, max: 12, value: draft.concurrency, onChange: (e) => setDraft({ ...draft, concurrency: e.target.value }) })),
              h("div", { className: "ma-field" }, h("label", null, "超时（秒）"), h("input", { className: "ma-input", type: "number", min: 5, max: 1800, step: 10, value: draft.timeoutSec, onChange: (e) => setDraft({ ...draft, timeoutSec: e.target.value }) })),
            ),
            h("div", { className: "ma-section-title" }, "本机存档"),
            h(
              "div",
              { className: "ma-kv" },
              h("span", null, "目录 ", h("b", null, storage?.dir || "—")),
            ),
            h(
              "div",
              { style: { display: "flex", gap: "8px", marginTop: "16px", justifyContent: "flex-end" } },
              h(Btn, { variant: "ghost", onClick: onClose }, "取消"),
              h(Btn, { variant: "primary", onClick: save, disabled: saving, icon: "check" }, saving ? "保存中…" : "保存"),
            ),
          ),
        ),
      );
    }