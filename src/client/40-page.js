/* ------------------------------ 主页面 ------------------------------ */

    const DEFAULT_DRAFT = {
      question: "",
      thinking: {},
      system: "",
      title: "",
      questionId: "",
      judgeKey: "",
      testCommand: "",
      temperature: 0.7,
      maxTokens: 2048,
      concurrency: 4,
      timeoutSec: 180,
    };

    function readSaved() {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : null;
      } catch {
        return null;
      }
    }

    function mergeEntries(previous, incoming) {
      const map = new Map((previous || []).map((e) => [e.key, e]));
      return (incoming || []).map((entry) => {
        const old = map.get(entry.key) || {};
        const output = (entry.output || "").length >= (old.output || "").length ? entry.output || "" : old.output || "";
        const reasoning =
          (entry.reasoning || "").length >= (old.reasoning || "").length ? entry.reasoning || "" : old.reasoning || "";
        return { ...old, ...entry, output, reasoning };
      });
    }

    function orderKeys(run) {
      const entries = run?.entries || [];
      const known = new Set(entries.map((e) => e.key));
      const order = (Array.isArray(run?.order) ? run.order : []).filter((key) => known.has(key));
      const seen = new Set(order);
      return [...order, ...entries.filter((e) => !seen.has(e.key)).map((e) => e.key)];
    }

    function orderedEntries(run) {
      const map = new Map((run?.entries || []).map((e) => [e.key, e]));
      return orderKeys(run)
        .map((key, index) => {
          const entry = map.get(key);
          return entry ? { ...entry, manualRank: index + 1 } : null;
        })
        .filter(Boolean);
    }

    function RailIcon({ size }) {
      const px = Number(size) || 18;
      return h(
        "svg",
        { width: px, height: px, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
        h("path", {
          d: "M6 20v-7M12 20V5M18 20v-4",
          stroke: "currentColor",
          strokeWidth: 1.9,
          strokeLinecap: "round",
        }),
        h("path", {
          d: "M3.5 20h17",
          stroke: "currentColor",
          strokeWidth: 1.5,
          strokeLinecap: "round",
          opacity: 0.6,
        }),
      );
    }

    function ArenaPage() {
      const saved = useMemo(readSaved, []);
      const preview = typeof window !== "undefined" && window.__MA_PREVIEW__ === true;

      const [boot, setBoot] = useState(null);
      const [bootError, setBootError] = useState("");
      const [draft, setDraft] = useState({ ...DEFAULT_DRAFT, ...(saved?.draft || {}) });
      const [selected, setSelected] = useState(Array.isArray(saved?.selected) ? saved.selected : []);
      const [run, setRun] = useState(null);
      const [archivedRun, setArchivedRun] = useState(null);
      const [running, setRunning] = useState(false);
      const [composerOpen, setComposerOpen] = useState(true);
      const [anon, setAnon] = useState(true);
      const [revealed, setRevealed] = useState({});
      const [hidden, setHidden] = useState({});
      const [focusKey, setFocusKey] = useState(null);
      const [modal, setModal] = useState(null);
      const [toast, setToast] = useState(null);
      const [busyKey, setBusyKey] = useState("");
      const [bank, setBank] = useState(null);
      const [bankBusy, setBankBusy] = useState(false);
      const [bankSeed, setBankSeed] = useState("");
      const [judgeBusy, setJudgeBusy] = useState(false);
      const [now, setNow] = useState(Date.now());
      const abortRef = useRef(null);
      const toastSeq = useRef(0);
      const anonTouched = useRef(false);

      const say = useCallback((message, kind = "info") => {
        toastSeq.current += 1;
        setToast({ id: toastSeq.current, message, kind });
      }, []);

      useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(null), 4200);
        return () => clearTimeout(timer);
      }, [toast]);

      const refresh = useCallback(async () => {
        try {
          const data = await api("/state");
          setBoot(data);
          setBootError("");
          setSelected((prev) => {
            const keys = new Set(data.models.map((m) => m.key));
            const kept = prev.filter((key) => keys.has(key));
            if (kept.length) return kept;
            if (prev.length) return kept;
            return data.models
              .filter((m) => m.enabled)
              .slice(0, Math.min(3, data.models.filter((m) => m.enabled).length))
              .map((m) => m.key);
          });
          return data;
        } catch (error) {
          setBootError(String(error?.message || error));
          return null;
        }
      }, []);

      useEffect(() => {
        refresh().then((data) => {
          if (!data) return;
          if (!saved?.draft) {
            setDraft((prev) => ({
              ...prev,
              maxTokens: data.settings.maxTokens,
              temperature: data.settings.temperature,
              concurrency: data.settings.concurrency,
              timeoutSec: Math.round((data.settings.timeoutMs || 180000) / 1000),
            }));
          }
        });
      }, [refresh]);

      const loadBank = useCallback(
        async (force = false) => {
          if (bank && !force) return bank;
          setBankBusy(true);
          try {
            const data = await getQuestions();
            setBank(data);
            return data;
          } catch (error) {
            say(String(error?.message || error), "error");
            return null;
          } finally {
            setBankBusy(false);
          }
        },
        [bank, say],
      );

      const openBank = useCallback(
        (seed = "") => {
          setBankSeed(typeof seed === "string" ? seed : "");
          setModal("bank");
          loadBank();
        },
        [loadBank],
      );

      const pickQuestion = useCallback(
        (question) => {
          setDraft((prev) => ({
            ...prev,
            question: question.prompt,
            title: prev.title && prev.title.trim() ? prev.title : question.title,
            questionId: question.id || "",
            testCommand: question.testCommand || "",
          }));
          setModal(null);
          say(`已载入「${question.title}」`, "ok");
        },
        [say],
      );

      const addBankQuestion = useCallback(
        async (payload) => {
          try {
            const data = await createQuestion(payload);
            setBank((prev) => ({
              questions: [data.question, ...(prev?.questions || [])],
              total: data.total,
              builtin: prev?.builtin ?? 27,
              custom: data.custom,
            }));
            say("已加入题库", "ok");
            return { ok: true };
          } catch (error) {
            return { ok: false, error: String(error?.message || error) };
          }
        },
        [say],
      );

      const removeBankQuestion = useCallback(
        async (question) => {
          if (typeof window !== "undefined" && !window.confirm(`从题库删除「${question.title}」？`)) return;
          try {
            const data = await deleteQuestion(question.id);
            setBank((prev) =>
              prev
                ? {
                    ...prev,
                    questions: prev.questions.filter((q) => q.id !== question.id),
                    total: data.total,
                    custom: data.custom,
                  }
                : prev,
            );
            say("已删除", "ok");
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      useEffect(() => {
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify({ draft, selected }));
        } catch {
          /* 隐私模式下写不了就算了 */
        }
      }, [draft, selected]);

      useEffect(() => {
        if (!running) return undefined;
        const timer = setInterval(() => setNow(Date.now()), 200);
        return () => clearInterval(timer);
      }, [running]);

      useEffect(() => {
        if (!boot?.settings || anonTouched.current) return;
        setAnon(boot.settings.defaultAnonymous !== false);
      }, [boot?.settings]);

      useEffect(() => {
        if (draft.judgeKey && selected.includes(draft.judgeKey)) {
          setDraft((prev) => ({ ...prev, judgeKey: "" }));
        }
      }, [selected, draft.judgeKey]);

      useEffect(() => {
        const onKey = (e) => {
          if (e.key === "Escape") setFocusKey(null);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, []);

      const models = boot?.models || [];
      const display = archivedRun || run;

      const patchDisplayEntries = useCallback(
        (mapper) => {
          const apply = (prev) => (prev ? { ...prev, entries: prev.entries.map(mapper) } : prev);
          if (archivedRun) setArchivedRun(apply);
          else setRun(apply);
        },
        [archivedRun],
      );

      const start = useCallback(async () => {
        if (running) return;
        const question = String(draft.question || "").trim();
        if (!question) {
          say("先把题目写上", "error");
          return;
        }
        if (!selected.length) {
          say("至少选一个模型", "error");
          return;
        }
        if (draft.judgeKey && selected.includes(draft.judgeKey)) {
          say("评委不能同时参赛，请换一个评委或取消该考生", "error");
          return;
        }
        setArchivedRun(null);
        setComposerOpen(false);
        setRunning(true);
        setNow(Date.now());
        const skeleton = selected.map((key) => {
          const model = models.find((m) => m.key === key) || {};
          return {
            key,
            label: model.label || key,
            provider: model.provider || "",
            providerLabel: model.providerLabel || "",
            model: model.model || "",
            source: model.source || "dsh",
            status: "running",
            output: "",
            reasoning: "",
            usage: null,
            usageSource: "pending",
            latencyMs: null,
            durationMs: null,
            cost: null,
            score: {},
          };
        });
        setRun({ id: "pending", startedAtMs: Date.now(), startedAt: new Date().toISOString(), entries: skeleton, status: "running", ranking: [], totals: null });

        const controller = new AbortController();
        abortRef.current = controller;

        const handle = (event, data) => {
          if (event === "run") {
            setRun((prev) =>
              prev
                ? {
                    ...prev,
                    id: data.id,
                    startedAt: data.startedAt,
                    startedAtMs: new Date(data.startedAt).getTime() || prev.startedAtMs,
                    params: data.params,
                    weights: data.weights,
                    judge: data.judge ?? prev.judge ?? null,
                    objective: data.objective ?? prev.objective ?? null,
                    entries: mergeEntries(prev.entries, data.entries.map((e) => ({ ...e, status: "running" }))),
                  }
                : prev,
            );
          } else if (event === "delta") {
            patchDisplayEntries((entry) =>
              entry.key === data.key
                ? data.kind === "reasoning"
                  ? { ...entry, reasoning: (entry.reasoning || "") + data.text }
                  : { ...entry, output: (entry.output || "") + data.text }
                : entry,
            );
          } else if (event === "entry") {
            patchDisplayEntries((entry) =>
              entry.key === data.entry.key
                ? {
                    ...entry,
                    ...data.entry,
                    output: (data.entry.output || "").length >= (entry.output || "").length ? data.entry.output : entry.output,
                    reasoning:
                      (data.entry.reasoning || "").length >= (entry.reasoning || "").length
                        ? data.entry.reasoning
                        : entry.reasoning,
                  }
                : entry,
            );
          } else if (event === "objective-row") {
            setRun((prev) =>
              prev
                ? {
                    ...prev,
                    entries: prev.entries.map((entry) =>
                      entry.key === data.row.key ? { ...entry, objective: data.row } : entry,
                    ),
                  }
                : prev,
            );
          } else if (event === "objective-done") {
            setRun((prev) =>
              prev
                ? {
                    ...prev,
                    objective: data.objective,
                    entries: mergeEntries(prev.entries, data.entries || []),
                  }
                : prev,
            );
          } else if (event === "judge") {
            setRun((prev) => (prev ? { ...prev, judge: data.judge } : prev));
          } else if (event === "run-done") {
            setRun((prev) =>
              prev
                ? {
                    ...prev,
                    id: data.id,
                    status: data.status,
                    endedAt: data.endedAt,
                    durationMs: data.durationMs,
                    totals: data.totals,
                    ranking: data.ranking,
                    order: data.order || prev.order,
                    weightsUsed: data.weightsUsed,
                    objective: data.objective ?? prev.objective,
                    judge: data.judge ?? prev.judge,
                    entries: mergeEntries(prev.entries, data.entries),
                  }
                : prev,
            );
            refresh();
          } else if (event === "error") {
            say(String(data.message || "运行出错"), "error");
          }
        };

        try {
          await streamRun(
            {
              question,
              system: draft.system || "",
              title: draft.title || "",
              modelKeys: selected,
              judgeKey: draft.judgeKey || "",
              questionId: draft.questionId || "",
              testCommand: draft.testCommand || "",
              thinking: draft.thinking || {},
              params: {
                temperature: Number(draft.temperature),
                maxTokens: Number(draft.maxTokens),
                concurrency: Number(draft.concurrency),
                timeoutMs: Number(draft.timeoutSec) * 1000,
              },
            },
            { signal: controller.signal, onEvent: handle },
          );
        } catch (error) {
          if (error?.name !== "AbortError") say(String(error?.message || error), "error");
        } finally {
          setRunning(false);
          abortRef.current = null;
        }
      }, [draft, models, patchDisplayEntries, refresh, running, say, selected]);

      const stop = useCallback(async () => {
        const id = run?.id;
        if (!id || String(id).startsWith("pending")) {
          abortRef.current?.abort();
          setRunning(false);
          return;
        }
        try {
          await post("/run/abort", { runId: id });
          say("已请求收卷，正在保存成绩…");
        } catch (error) {
          say(String(error?.message || error), "error");
          abortRef.current?.abort();
        }
      }, [run, say]);

      /** 手动排名：先本地生效，再落档；服务端顺序为准。 */
      const reorder = useCallback(
        async (keys) => {
          const target = display;
          if (!target?.id || String(target.id).startsWith("pending")) return;
          const apply = (prev) => (prev ? { ...prev, order: keys } : prev);
          if (archivedRun) setArchivedRun(apply);
          else setRun(apply);
          try {
            const res = await api(`/runs/${target.id}/ranking`, {
              method: "PATCH",
              body: JSON.stringify({ order: keys }),
            });
            const sync = (prev) => (prev && prev.id === target.id ? { ...prev, order: res.order } : prev);
            setRun(sync);
            setArchivedRun(sync);
            setBoot((prev) =>
              prev ? { ...prev, archived: res.archived, leaderboard: res.leaderboard } : prev,
            );
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [archivedRun, display, say],
      );

      /** 人评提交：先落人评顺序，再向宿主请求揭晓已封存的评委。 */
      const submitReview = useCallback(async () => {
        const target = display;
        if (!target?.id || String(target.id).startsWith("pending") || judgeBusy) return;
        setJudgeBusy(true);
        try {
          const res = await post(`/runs/${target.id}/review`, { order: orderKeys(target) });
          const patch = (prev) => (prev && prev.id === target.id ? { ...prev, ...res.run } : prev);
          setRun(patch);
          setArchivedRun(patch);
          setBoot((prev) =>
            prev ? { ...prev, archived: res.archived, leaderboard: res.leaderboard } : prev,
          );
          say(res.judge?.status === "done" ? "评委已揭晓，人评仍是最终名次" : "已提交人评；评委没有完成，请看评委席", res.judge?.status === "done" ? "ok" : "error");
        } catch (error) {
          say(String(error?.message || error), "error");
        } finally {
          setJudgeBusy(false);
        }
      }, [archivedRun, display, judgeBusy, say]);

      const toggleReveal = useCallback((key) => {
        setRevealed((prev) => ({ ...prev, [key]: !prev[key] }));
      }, []);

      const revealAll = useCallback(() => {
        const target = display;
        if (!target) return;
        const all = {};
        for (const entry of target.entries || []) all[entry.key] = true;
        setRevealed(all);
      }, [display]);

      const resetBlind = useCallback(() => setRevealed({}), []);

      const hideEntry = useCallback((key) => setHidden((prev) => ({ ...prev, [key]: true })), []);

      const openRun = useCallback(
        async (id) => {
          try {
            const res = await api(`/runs/${id}`);
            setArchivedRun(res.run);
            setModal(null);
            setComposerOpen(false);
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const removeRun = useCallback(
        async (id) => {
          if (typeof window !== "undefined" && !window.confirm("删除这场存档？不可恢复。")) return;
          try {
            const res = await api(`/runs/${id}`, { method: "DELETE" });
            setBoot((prev) => (prev ? { ...prev, archived: res.archived, leaderboard: res.leaderboard } : prev));
            if (archivedRun?.id === id) setArchivedRun(null);
            say("已删除", "ok");
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [archivedRun, say],
      );

      const exportRun = useCallback(
        (id, format) => {
          if (!id) return;
          if (preview) {
            say("预览模式不生成文件；装进 DSH 后可导出 MD / CSV");
            return;
          }
        const link = document.createElement("a");
        link.href = `${API}/runs/${id}/export?format=${format}`;
        link.download = `model-arena-${id}.${format}`;
        link.rel = "noopener";
        document.body.appendChild(link);
          link.click();
          link.remove();
        },
        [preview, say],
      );

      const toggleModel = useCallback(
        async (model) => {
          try {
            const res = await post("/models/overrides", { key: model.key, enabled: !model.enabled });
            setBoot((prev) => (prev ? { ...prev, models: res.models } : prev));
            setSelected((prev) => prev.filter((key) => res.models.some((m) => m.key === key && m.enabled)));
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const setPrice = useCallback(
        async (model, field, value) => {
          const price = { in: model.price?.in ?? null, out: model.price?.out ?? null, [field]: value };
          try {
            const res = await post("/models/overrides", { key: model.key, price });
            setBoot((prev) => (prev ? { ...prev, models: res.models } : prev));
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const addCustom = useCallback(
        async (payload) => {
          try {
            const res = await post("/models/custom", payload);
            setBoot((prev) => (prev ? { ...prev, models: res.models } : prev));
            say("已添加，立即可用", "ok");
            return true;
          } catch (error) {
            say(String(error?.message || error), "error");
            return false;
          }
        },
        [say],
      );

      const deleteCustom = useCallback(
        async (model) => {
          if (!model.customId) return;
          if (typeof window !== "undefined" && !window.confirm(`删除自定义端点「${model.label}」？`)) return;
          try {
            const res = await api(`/models/${model.customId}`, { method: "DELETE" });
            setBoot((prev) => (prev ? { ...prev, models: res.models } : prev));
            say("已删除", "ok");
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const testModel = useCallback(
        async (model) => {
          setBusyKey(model.key);
          try {
            const res = await post(`/models/${encodeURIComponent(model.key)}/test`, {});
            say(`连通 OK · 首字 ${dur(res.latencyMs)} · ${count(tokensOf(res.usage))} tokens · ${money(res.cost)}`, "ok");
          } catch (error) {
            say(`连通失败：${String(error?.message || error)}`, "error");
          } finally {
            setBusyKey("");
          }
        },
        [say],
      );

      const saveSettings = useCallback(
        async (patch) => {
          try {
            const res = await api("/settings", { method: "PATCH", body: JSON.stringify(patch) });
            setBoot((prev) => (prev ? { ...prev, settings: res.settings } : prev));
            setModal(null);
            say("设置已保存", "ok");
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const duration = display
        ? display.durationMs || (running && display.startedAtMs ? now - display.startedAtMs : null)
        : null;
      const weights = display?.weights || boot?.settings?.weights;
      const totalTokens = display?.totals?.tokens;
      const showReference = display?.showReference ?? boot?.settings?.showReference !== false;
      const judge = display?.judge || null;
      const judgeSealed = Boolean(judge && judge.sealed !== false);
      const judgePending = judge && (judge.status === "pending" || judge.status === "running");
      const ordered = display ? orderedEntries(display) : [];
      const ranked = Boolean(display) && ordered.map((entry) => entry.key).join("|") !== (display.entries || []).map((entry) => entry.key).join("|");
      const rankOf = new Map(ordered.map((entry, index) => [entry.key, index + 1]));
      const numbered = (display?.entries || []).map((entry) => ({ ...entry, manualRank: rankOf.get(entry.key) || 0 }));
      const visible = numbered.filter((entry) => !hidden[entry.key]);
      const hiddenCount = numbered.length - visible.length;
      const numbers = {};
      (display?.entries || []).forEach((entry, index) => {
        numbers[entry.key] = index + 1;
      });
      const focusEntry = visible.find((entry) => entry.key === focusKey) || null;
      const focusIndex = focusEntry ? visible.indexOf(focusEntry) : -1;
      const totalOfEntry = (entry) => tokensOf(entry.usage);

      return h(
        "div",
        { className: "ma-root" },
        h(
          "div",
          { className: "ma-shell" },
          h(
            "header",
            { className: "ma-head" },
            h(
              "div",
              { className: "ma-brand" },
              h("div", { className: "ma-logo" }),
              h(
                "div",
                null,
                h("h1", { className: "ma-title" }, "模型擂台", h("span", null, "arena")),
                h("p", { className: "ma-sub" }, "同一道题 · 编号盲评 · 并排阅卷 · 手动排名 · 计时计费"),
              ),
            ),
            h(
              "div",
              { className: "ma-pills" },
              h("span", { className: "ma-pill" }, h("i"), h("b", null, models.length), " 个模型"),
              h("span", { className: "ma-pill" }, h("b", null, boot?.archived?.length || 0), " 场存档"),
              h(
                "span",
                { className: "ma-pill", title: boot?.storage?.file || "" },
                preview ? "预览模式" : "本机存档",
              ),
            ),
            h(
              "div",
              { className: "ma-actions" },
              h(Btn, { icon: "grid", onClick: () => setModal("models") }, "模型管理"),
              h(Btn, { icon: "archive", onClick: () => setModal("archive") }, "存档 · 总榜"),
              h(Btn, { icon: "gear", onClick: () => setModal("settings") }, "设置"),
            ),
          ),

          bootError
            ? h(
                "div",
                { className: "ma-banner" },
                h(Icon, { name: "alert", size: 14 }),
                h("span", null, `读不到擂台状态：${bootError}`),
                h(Btn, { variant: "ghost", tiny: true, onClick: refresh }, "重试"),
              )
            : null,

          !boot && !bootError
            ? h("section", { className: "ma-panel ma-composer" }, h("div", { className: "ma-skel" }, h("i", { style: { width: "38%" } }), h("i", { style: { width: "76%" } }), h("i", { style: { width: "58%" } })))
            : null,

          boot && models.length === 0
            ? h(
                "section",
                { className: "ma-panel" },
                h(
                  Empty,
                  {
                    title: "还没有可用模型",
                    actions: [
                      h(Btn, { key: "a", variant: "primary", icon: "plus", onClick: () => setModal("models") }, "添加自定义端点"),
                      h(Btn, { key: "b", icon: "refresh", onClick: refresh }, "重新读取 DSH 模型"),
                    ],
                  },
                  "两条路：在 DSH 设置里配好服务商（这里会自动出现），或者在「模型管理 → 自定义端点」直接填 baseUrl、Key 和模型 ID。",
                ),
              )
            : null,

          boot && models.length
            ? h(Composer, {
                open: composerOpen || !display,
                onToggle: () => setComposerOpen(true),
                draft,
                setDraft,
                models,
                selected,
                setSelected,
                running,
                onStart: start,
                onStop: stop,
                onOpenModels: () => setModal("models"),
                onOpenBank: () => openBank(""),
                onSaveCurrent: () => openBank(draft.question),
                bankCount: bank?.total ?? boot?.questionBank?.total ?? 0,
                preview,
              })
            : null,

          boot && models.length && !display
            ? h(
                "div",
                { className: "ma-flow" },
                ["写题", "勾模型 · 自动编号", "开考", "逐个揭秘", "拖排名"].map((label, index) =>
                  h(
                    "span",
                    { className: "ma-flow-step", key: label },
                    h("em", null, String(index + 1).padStart(2, "0")),
                    label,
                  ),
                ),
                boot.archived && boot.archived.length
                  ? h(Btn, { tiny: true, variant: "ghost", onClick: () => openRun(boot.archived[0].id) }, "看最近一场")
                  : null,
              )
            : null,

          display
            ? h(
                "section",
                { className: "ma-panel ma-toolbar" },
                h(
                  "h2",
                  null,
                  "本场",
                  h("span", { className: "ma-tag " + (archivedRun ? "arch" : "live") }, archivedRun ? "存档" : running ? "进行中" : "已结束"),
                ),
                h(
                  "div",
                  { className: "ma-toolbar-meta" },
                  h("span", null, "墙钟 ", h("b", null, dur(duration))),
                  h("span", null, "tokens ", h("b", null, totalTokens ? count(totalTokens) : "—")),
                  h("span", null, "花费 ", h("b", null, money(display.totals?.cost ?? null))),
                  h("span", null, h("b", null, display.entries.filter((e) => e.status === "ok").length), "/", display.entries.length, " 完成"),
                  display.endedAt ? h("span", null, clock(display.endedAt)) : null,
                ),
                h(
                  "div",
                  { className: "ma-actions" },
                  judge
                    ? judgeSealed
                      ? judgePending
                        ? h("span", { className: "ma-judge-state" }, h(Icon, { name: "judge", size: 12 }), "评委评阅中…")
                        : h(
                            Btn,
                            {
                              tiny: true,
                              icon: "judge",
                              variant: "primary",
                              disabled: judgeBusy,
                              onClick: submitReview,
                              title: "先提交你的人评排名，再揭晓评委分数；评委结果不会改你的名次",
                            },
                            judgeBusy ? "揭晓中…" : "提交人评 · 揭晓评委",
                          )
                      : h("span", { className: "ma-judge-state done" }, h(Icon, { name: "judge", size: 12 }), "评委已揭晓")
                    : null,
                  h(
                    "span",
                    { className: "ma-anon-toggle", title: "盲评：先按编号隐藏模型身份，看完答卷再揭秘" },
                    h("span", null, "盲评"),
                    h("button", {
                      type: "button",
                      className: "ma-switch",
                      "data-on": anon ? "1" : "0",
                      "aria-label": "盲评模式",
                      onClick: () => {
                        anonTouched.current = true;
                        setAnon((prev) => !prev);
                      },
                    }),
                  ),
                  anon
                    ? h(
                        Btn,
                        {
                          tiny: true,
                          variant: "ghost",
                          icon: "eye",
                          disabled: ordered.length === 0,
                          onClick: () => (ordered.every((entry) => revealed[entry.key]) ? resetBlind() : revealAll()),
                        },
                        ordered.length && ordered.every((entry) => revealed[entry.key]) ? "恢复匿名" : "全部揭秘",
                      )
                    : null,
                  hiddenCount
                    ? h(
                        Btn,
                        { tiny: true, variant: "ghost", icon: "refresh", onClick: () => setHidden({}) },
                        `已隐藏 ${hiddenCount} · 恢复`,
                      )
                    : null,
                  archivedRun
                    ? h(Btn, { tiny: true, icon: "refresh", onClick: () => { setArchivedRun(null); setComposerOpen(true); } }, "回到本场")
                    : null,
                  h(
                    Btn,
                    {
                      tiny: true,
                      variant: "ghost",
                      icon: "download",
                      disabled: !display.id || String(display.id).startsWith("pending"),
                      onClick: () => exportRun(display.id, "md"),
                    },
                    "导出 MD",
                  ),
                  h(
                    Btn,
                    {
                      tiny: true,
                      variant: "ghost",
                      icon: "play",
                      disabled: running,
                      onClick: () => {
                        if (archivedRun) {
                          setDraft((prev) => ({
                            ...prev,
                            question: archivedRun.question,
                            system: archivedRun.system || "",
                            title: archivedRun.title || "",
                            temperature: archivedRun.params?.temperature ?? prev.temperature,
                            maxTokens: archivedRun.params?.maxTokens ?? prev.maxTokens,
                          }));
                          setSelected(archivedRun.entries.map((e) => e.key).filter((key) => models.some((m) => m.key === key)));
                          setArchivedRun(null);
                          setRun(null);
                          setComposerOpen(true);
                          say("已载入原题与模型，点「开始考试」再跑一场");
                        } else {
                          start();
                        }
                      },
                    },
                    archivedRun ? "用此题重考" : "再考一次",
                  ),
                ),
              )
            : null,

          display && focusEntry
            ? h(FocusPanel, {
                entry: focusEntry,
                no: numbers[focusEntry.key] || focusEntry.manualRank,
                position: focusEntry.manualRank,
                ranked,
                anon,
                revealed: Boolean(revealed[focusEntry.key]),
                showReference,
                total: totalOfEntry(focusEntry),
                onReveal: () => toggleReveal(focusEntry.key),
                hasPrev: focusIndex > 0,
                hasNext: focusIndex >= 0 && focusIndex < visible.length - 1,
                onPrev: () => setFocusKey(visible[Math.max(0, focusIndex - 1)].key),
                onNext: () => setFocusKey(visible[Math.min(visible.length - 1, focusIndex + 1)].key),
                onClose: () => setFocusKey(null),
              })
            : null,

          display && !focusEntry
            ? h(
                "div",
                { className: "ma-grid" },
                visible.map((entry) =>
                  h(ResultCard, {
                    key: entry.key,
                    entry,
                    run: display,
                    tick: now,
                    no: numbers[entry.key] || entry.manualRank,
                    position: entry.manualRank,
                    ranked,
                    anon,
                    revealed: Boolean(revealed[entry.key]),
                    showReference,
                    onReveal: () => toggleReveal(entry.key),
                    onHide: () => hideEntry(entry.key),
                    onMaximize: () => setFocusKey(entry.key),
                  }),
                ),
                visible.length === 0
                  ? h(
                      "div",
                      { className: "ma-panel ma-empty" },
                      h("h3", null, "面板都收起来了"),
                      h("p", null, "点上方「恢复」把隐藏的模型放回并排视图。"),
                      h("div", { className: "ma-actions" }, h(Btn, { tiny: true, icon: "refresh", onClick: () => setHidden({}) }, "全部恢复")),
                    )
                  : null,
              )
            : null,

          display && ordered.length
            ? h(RankTable, {
                run: display,
                rows: ordered,
                anon,
                revealedMap: revealed,
                showReference,
                weights,
                numbers,
                ranked,
                onReveal: toggleReveal,
                onReorder: reorder,
                onMaximize: (key) => setFocusKey(key),
              })
            : null,

          display && judge && !judgeSealed
            ? h(JudgePanel, {
                run: display,
                rows: ordered,
                anon,
                revealedMap: revealed,
                numbers,
              })
            : null,

          display
            ? h(
                "p",
                { className: "ma-note", style: { textAlign: "center", borderTop: "none" } },
                "同题同参：题目、系统提示、温度、maxTokens、超时对每个模型完全一致；只有模型不同。",
              )
            : null,
        ),

        modal === "archive"
          ? h(ArchiveDrawer, {
              archived: boot?.archived || [],
              leaderboard: boot?.leaderboard || [],
              onOpen: openRun,
              onDelete: removeRun,
              onExport: exportRun,
              onClose: () => setModal(null),
            })
          : null,
        modal === "models"
          ? h(ModelsModal, {
              models,
              hasLlm: Boolean(boot?.hasLlm),
              busy: busyKey,
              onToggle: toggleModel,
              onPrice: setPrice,
              onAdd: addCustom,
              onDelete: deleteCustom,
              onTest: testModel,
              onClose: () => setModal(null),
            })
          : null,
        modal === "bank"
          ? h(BankModal, {
              bank,
              busy: bankBusy,
              seed: bankSeed,
              onPick: pickQuestion,
              onAdd: addBankQuestion,
              onDelete: removeBankQuestion,
              onClose: () => setModal(null),
            })
          : null,
        modal === "settings" && boot
          ? h(SettingsModal, {
              settings: boot.settings,
              storage: boot.storage,
              onSave: saveSettings,
              onClose: () => setModal(null),
            })
          : null,
        toast
          ? h(
              "div",
              { className: "ma-toast", "data-kind": toast.kind },
              h(Icon, { name: toast.kind === "error" ? "alert" : "check", size: 14 }),
              h("span", null, toast.message),
            )
          : null,
      );
    }

    class Boundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      render() {
        if (this.state.error) {
          return h(
            "div",
            { className: "ma-root" },
            h(
              "section",
              { className: "ma-panel ma-composer" },
              h("b", null, "模型擂台渲染出错"),
              h("pre", { className: "ma-error", style: { marginTop: "10px" } }, String(this.state.error?.stack || this.state.error)),
              h(Btn, { style: { marginTop: "10px" }, onClick: () => this.setState({ error: null }) }, "重试渲染"),
            ),
          );
        }
        return this.props.children;
      }
    }

/* ------------------------------ 注册 ------------------------------ */

    const inject = ["slots"];

    /**
     * 0.2 → 3.x 的注册适配层：
     * - slots.inject/register 仍是 3.x 的公开契约；
     * - 任一槽位注册失败只影响该入口，不拖垮整个客户端插件；
     * - 返回的 disposer 统一收口，宿主卸载/HMR 时不残留。
     */
    function apply(ctx) {
      ensureStyles();
      const disposers = [];
      const failures = [];

      const mount = (slot, options, component) => {
        try {
          if (!ctx?.slots || typeof ctx.slots.inject !== "function" || typeof ctx.slots.register !== "function") {
            throw new Error("当前客户端没有 ctx.slots.inject/register");
          }
          const off = ctx.slots.inject(slot, () => ctx.slots.register(options, component));
          if (typeof off === "function") disposers.push(off);
        } catch (error) {
          failures.push(`${slot}: ${String(error?.message || error)}`);
          console.error(`[dsh-model-arena] 槽位 ${slot} 注册失败`, error);
        }
      };

      mount(
        "main",
        {
          name: "main",
          key: PANEL_ID,
        },
        () => h(Boundary, null, h(ArenaPage)),
      );

      mount(
        "sidebar.panellist",
        {
          name: "sidebar.panellist",
          id: PANEL_ID,
          order: 8,
          label: () => "模型擂台",
        },
        () => h(RailIcon),
      );

      if (failures.length) {
        console.error(
          `[dsh-model-arena] 客户端 ${failures.length} 个入口未注册；若左侧看不到「模型擂台」，请把这段日志发给开发者：`,
          failures,
        );
      }

      ctx.effect(
        () => () => {
          for (const off of disposers.splice(0)) {
            try {
              off();
            } catch {
              /* 槽位已随宿主折叠，忽略重复释放 */
            }
          }
        },
        "dsh-model-arena: panel lifecycle",
      );
    }

    exports.apply = apply;
    exports.inject = inject;
    exports.PANEL_ID = PANEL_ID;
    exports.ArenaPage = ArenaPage;
    return module.exports;
  },
});