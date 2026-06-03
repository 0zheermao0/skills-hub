import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import type { AgentId, AgentProfile, ConfigFile, DirectoryEntry, LinkState, OperationResponse, SkillEntry } from "../shared/types";
import "./styles.css";

type Filter = "all" | "linked" | "missing" | "conflicts";
type PickerTarget = "hub" | "project";
type FocusPanel = "hub" | "agents" | "projects" | "security" | "logs";

const statusLabels: Record<string, string> = {
  missing: "Missing",
  linked: "Linked",
  "in-place": "Linked",
  "linked-other": "Other link",
  "real-directory": "Real directory",
  "real-file": "Real file",
  "broken-link": "Broken link"
};

const statusIcons: Record<string, string> = {
  missing: "do_not_disturb",
  linked: "link",
  "in-place": "folder_open",
  "linked-other": "warning",
  "real-directory": "folder_managed",
  "real-file": "draft",
  "broken-link": "link_off"
};

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) }
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

function isConflict(status?: string) {
  return status === "linked-other" || status === "real-directory" || status === "real-file" || status === "broken-link";
}

function primaryStatus(states: Array<LinkState | undefined>) {
  return states.find((state) => isConflict(state?.status))?.status || states.find((state) => state?.status === "linked" || state?.status === "in-place")?.status || states[0]?.status || "missing";
}

function App() {
  const [config, setConfig] = useState<ConfigFile | null>(null);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [activeAgents, setActiveAgents] = useState<AgentId[]>(["opencode"]);
  const [skills, setSkills] = useState<SkillEntry[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [linkStates, setLinkStates] = useState<LinkState[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [log, setLog] = useState<string[]>(["Ready. Select a hub path, target project, agent, and skills."]);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [browserPath, setBrowserPath] = useState("");
  const [manualPath, setManualPath] = useState("");
  const [browserEntries, setBrowserEntries] = useState<DirectoryEntry[]>([]);
  const [browserParent, setBrowserParent] = useState("");
  const [replaceSymlinks, setReplaceSymlinks] = useState(false);
  const [focusPanel, setFocusPanel] = useState<FocusPanel>("hub");
  const [agentDrafts, setAgentDrafts] = useState<Partial<Record<AgentId, string>>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void refreshBase();
  }, []);

  useEffect(() => {
    if (config?.hubPath) void refreshSkills(config.hubPath);
  }, [config?.hubPath]);

  useEffect(() => {
    setSelectedSkills([]);
  }, [config?.projectPath]);

  useEffect(() => {
    if (config && activeAgents.length) void refreshLinkStates();
  }, [config?.hubPath, config?.projectPath, activeAgents.join("|"), skills.map((skill) => skill.relativePath).join("|")]);

  useEffect(() => {
    setAgentDrafts(Object.fromEntries(agents.map((agent) => [agent.id, agent.targetTemplate])) as Partial<Record<AgentId, string>>);
  }, [agents]);

  useEffect(() => {
    const linkedSkills = new Set(linkStates.filter((state) => state.status === "linked" || state.status === "in-place").map((state) => state.skillRelativePath));
    if (!linkedSkills.size) return;
    setSelectedSkills((current) => {
      const next = new Set(current);
      linkedSkills.forEach((skillPath) => next.add(skillPath));
      return next.size === current.length ? current : [...next];
    });
  }, [linkStates]);

  async function refreshBase() {
    const [nextConfig, nextAgents] = await Promise.all([api<ConfigFile>("/api/config"), api<AgentProfile[]>("/api/agents")]);
    setConfig(nextConfig);
    setAgents(nextAgents);
  }

  async function refreshSkills(hubPath: string) {
    const nextSkills = await api<SkillEntry[]>(`/api/skills?hubPath=${encodeURIComponent(hubPath)}`);
    setSkills(nextSkills);
    setSelectedSkills((current) => current.filter((skillPath) => nextSkills.some((skill) => skill.relativePath === skillPath)));
  }

  async function refreshLinkStates() {
    if (!config || !skills.length) {
      setLinkStates([]);
      return;
    }
    const states = await api<LinkState[]>("/api/link-states", {
      method: "POST",
      body: JSON.stringify({ hubPath: config.hubPath, projectPath: config.projectPath, agentIds: activeAgents })
    });
    setLinkStates(states);
  }

  async function saveConfig(update: Partial<ConfigFile>) {
    const next = await api<ConfigFile>("/api/config", { method: "PUT", body: JSON.stringify(update) });
    setConfig(next);
  }

  async function openPicker(target: PickerTarget, startPath: string) {
    setPickerTarget(target);
    setManualPath(startPath);
    await browse(startPath);
  }

  async function browse(path: string) {
    const result = await api<{ path: string; parentPath: string; entries: DirectoryEntry[] }>(`/api/fs?path=${encodeURIComponent(path)}`);
    setBrowserPath(result.path);
    setManualPath(result.path);
    setBrowserParent(result.parentPath);
    setBrowserEntries(result.entries);
  }

  async function applyPicker() {
    if (!pickerTarget) return;
    await saveConfig(pickerTarget === "hub" ? { hubPath: browserPath } : { projectPath: browserPath });
    setLog((current) => [`Selected ${pickerTarget === "hub" ? "skills root" : "target project"}: ${browserPath}`, ...current]);
    setPickerTarget(null);
  }

  async function applyDirectPath(target: PickerTarget, path: string) {
    await saveConfig(target === "hub" ? { hubPath: path } : { projectPath: path });
    setLog((current) => [`Set ${target === "hub" ? "skills root" : "target project"}: ${path}`, ...current]);
  }

  function stateFor(skillPath: string, agentId: AgentId) {
    return linkStates.find((state) => state.skillRelativePath === skillPath && state.agentId === agentId);
  }

  const filteredSkills = useMemo(() => {
    return skills.filter((skill) => {
      const matchesSearch = `${skill.name} ${skill.relativePath}`.toLowerCase().includes(search.toLowerCase());
      if (!matchesSearch) return false;
      const states = activeAgents.map((agentId) => stateFor(skill.relativePath, agentId));
      if (filter === "linked") return states.some((state) => state?.status === "linked" || state?.status === "in-place");
      if (filter === "missing") return states.some((state) => state?.status === "missing");
      if (filter === "conflicts") return states.some((state) => isConflict(state?.status));
      return true;
    });
  }, [skills, search, filter, linkStates, activeAgents]);

  async function toggleAgent(agentId: AgentId) {
    const isActive = activeAgents.includes(agentId);
    if (isActive) {
      setActiveAgents((current) => current.filter((id) => id !== agentId));
      if (config && selectedSkills.length) {
        setBusy(true);
        try {
          const result = await api<OperationResponse>("/api/links", {
            method: "POST",
            body: JSON.stringify({
              mode: "unlink",
              hubPath: config.hubPath,
              projectPath: config.projectPath,
              agentIds: [agentId],
              skillRelativePaths: selectedSkills,
              dryRun: false,
              replaceConflictingSymlinks: replaceSymlinks
            })
          });
          const changed = result.results.filter((item) => item.changed).length;
          setLog((current) => [
            `${new Date().toLocaleTimeString()} Auto-unlink ${agentId}: ${changed}/${result.results.length} removed`,
            ...current
          ]);
          await refreshLinkStates();
        } catch (error) {
          setLog((current) => [`Error auto-unlinking ${agentId}: ${error instanceof Error ? error.message : String(error)}`, ...current]);
        } finally {
          setBusy(false);
        }
      }
    } else {
      setActiveAgents((current) => [...current, agentId]);
    }
  }

  function toggleSkill(skillPath: string) {
    setSelectedSkills((current) => (current.includes(skillPath) ? current.filter((path) => path !== skillPath) : [...current, skillPath]));
  }

  function showPanel(panel: FocusPanel) {
    setFocusPanel(panel);
    if (panel === "agents") setLog((current) => ["Agent target edit mode enabled. Change a relative target path and save it.", ...current]);
    if (panel === "projects") void openPicker("project", config?.projectPath || "/");
    if (panel === "security") setLog((current) => ["Security policy: real files/directories are never overwritten; unlink removes symlinks only.", ...current]);
    if (panel === "logs") setLog((current) => ["Audit log focused. Latest operations are visible in Operation Center.", ...current]);
    if (panel === "hub") setLog((current) => ["Hub inventory focused.", ...current]);
  }

  async function copyHubPath() {
    try {
      await navigator.clipboard.writeText(config?.hubPath || "");
      setLog((current) => ["Copied hub path to clipboard.", ...current]);
    } catch {
      setLog((current) => ["Clipboard copy is unavailable in this browser context.", ...current]);
    }
  }

  async function saveAgentTemplate(agentId: AgentId) {
    const targetTemplate = agentDrafts[agentId]?.trim();
    if (!targetTemplate) return;
    const nextConfig = await api<ConfigFile>(`/api/agents/${agentId}`, {
      method: "PUT",
      body: JSON.stringify({ targetTemplate })
    });
    setConfig(nextConfig);
    const nextAgents = await api<AgentProfile[]>("/api/agents");
    setAgents(nextAgents);
    setLog((current) => [`Updated ${agentId} target path to ${targetTemplate}.`, ...current]);
    await refreshLinkStates();
  }

  async function operate(mode: "link" | "unlink", dryRun = false) {
    if (!config || !activeAgents.length || !selectedSkills.length) return;
    setBusy(true);
    try {
      const result = await api<OperationResponse>("/api/links", {
        method: "POST",
        body: JSON.stringify({
          mode,
          hubPath: config.hubPath,
          projectPath: config.projectPath,
          agentIds: activeAgents,
          skillRelativePaths: selectedSkills,
          dryRun,
          replaceConflictingSymlinks: replaceSymlinks
        })
      });
      const changed = result.results.filter((item) => item.changed).length;
      setLog((current) => [
        `${new Date().toLocaleTimeString()} ${dryRun ? "Dry run" : mode === "link" ? "Link" : "Unlink"}: ${changed}/${result.results.length} changes`,
        ...result.results.slice(0, 8).map((item) => `${item.agentId} ${item.skillRelativePath}: ${item.message}`),
        ...current
      ]);
      await refreshLinkStates();
    } catch (error) {
      setLog((current) => [`Error: ${error instanceof Error ? error.message : String(error)}`, ...current]);
    } finally {
      setBusy(false);
    }
  }

  const previewStates = selectedSkills.flatMap((skillPath) => activeAgents.map((agentId) => stateFor(skillPath, agentId)).filter(Boolean) as LinkState[]);

  if (!config) return <div className="boot">Loading Skills Hub...</div>;

  return (
    <div className="console-shell">
      <header className="command-bar">
        <div className="brand">
          <span className="brand-title">Skills Hub</span>
          <span className="brand-subtitle">Local symlink control for coding-agent skills</span>
        </div>
        <button className="hub-pill" onClick={() => openPicker("hub", config.hubPath)} title={config.hubPath}>
          <span className="material-symbols-outlined">folder</span>
          <code>{config.hubPath}</code>
          <span className="material-symbols-outlined" onClick={(event) => { event.stopPropagation(); void copyHubPath(); }}>content_copy</span>
        </button>
        <div className="top-actions">
          <div className="server-pill"><span className="pulse-dot" />127.0.0.1:4173 online</div>
          <div className="icon-cluster">
            <button className="icon-button" title="Terminal" onClick={() => setLog((current) => ["Terminal hint: run npm start, then open http://127.0.0.1:4173.", ...current])}><span className="material-symbols-outlined">terminal</span></button>
            <button className="icon-button" title="Settings" onClick={() => showPanel("agents")}><span className="material-symbols-outlined">settings</span></button>
            <button className="icon-button" title="Help" onClick={() => setLog((current) => ["Flow: choose skills root, choose target project, select agents, dry run, then link.", ...current])}><span className="material-symbols-outlined">help</span></button>
          </div>
        </div>
      </header>

      <div className="workspace-grid">
        <nav className="side-nav" aria-label="Console navigation">
          <button className={`nav-link ${focusPanel === "hub" ? "active" : ""}`} title="Hub" onClick={() => showPanel("hub")}><span className="material-symbols-outlined">folder_managed</span></button>
          <button className={`nav-link ${focusPanel === "agents" ? "active" : ""}`} title="Agents" onClick={() => showPanel("agents")}><span className="material-symbols-outlined">robot_2</span></button>
          <button className={`nav-link ${focusPanel === "projects" ? "active" : ""}`} title="Projects" onClick={() => showPanel("projects")}><span className="material-symbols-outlined">account_tree</span></button>
          <button className={`nav-link ${focusPanel === "security" ? "active" : ""}`} title="Security" onClick={() => showPanel("security")}><span className="material-symbols-outlined">security</span></button>
          <button className={`nav-link ${focusPanel === "logs" ? "active" : ""}`} title="Logs" onClick={() => showPanel("logs")}><span className="material-symbols-outlined">list_alt</span></button>
          <button className="nav-link danger" title="Power" onClick={() => setLog((current) => ["Power action is disabled: stop the server from your terminal with Ctrl+C.", ...current])}><span className="material-symbols-outlined">power_settings_new</span></button>
        </nav>

        <aside className="config-rail">
          <div className="rail-block">
            <h2 className="section-title">Source & Target</h2>
            <PathBox title="Skills root" path={config.hubPath} onBrowse={() => openPicker("hub", config.hubPath)} onApply={(path) => applyDirectPath("hub", path)} />
            <PathBox title="Target project" path={config.projectPath} onBrowse={() => openPicker("project", config.projectPath)} onApply={(path) => applyDirectPath("project", path)} />
          </div>

          <div className="rail-block fill">
            <h2 className="section-title">Agent Targets</h2>
            <div className="agent-stack">
              {agents.map((agent) => (
                <div key={agent.id} className={`agent-tile ${activeAgents.includes(agent.id) ? "active" : ""} ${focusPanel === "agents" ? "editable" : ""}`}>
                  <button className="agent-select-button" onClick={() => { void toggleAgent(agent.id); }} title={`Toggle ${agent.name}`}>
                    <span>
                      <span className="agent-name">{agent.name}</span>
                      {focusPanel !== "agents" ? <code className="agent-template">{agent.targetTemplate}</code> : null}
                    </span>
                    <span className="material-symbols-outlined radio-icon">{activeAgents.includes(agent.id) ? "radio_button_checked" : "radio_button_unchecked"}</span>
                  </button>
                  {focusPanel === "agents" ? (
                    <form className="agent-template-form" onSubmit={(event) => { event.preventDefault(); void saveAgentTemplate(agent.id); }}>
                      <input
                        value={agentDrafts[agent.id] ?? agent.targetTemplate}
                        onChange={(event) => setAgentDrafts((current) => ({ ...current, [agent.id]: event.target.value }))}
                        placeholder=".agent/skills"
                      />
                      <button className="browse-button" type="submit">Save</button>
                    </form>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="safety-toggle">
            <label className="toggle-row">
              <input type="checkbox" checked={replaceSymlinks} onChange={(event) => setReplaceSymlinks(event.target.checked)} />
              <span className="switch" />
              <span>Replace conflicting symlinks only</span>
              <span className="material-symbols-outlined info-icon" title="Real files and directories are never overwritten.">info</span>
            </label>
          </div>
        </aside>

        <main className="inventory">
          <div className="inventory-head">
            <div className="inventory-title-row">
              <h1>Detected skills <span className="skill-count">({skills.length})</span></h1>
              <div className="search-wrap">
                <span className="material-symbols-outlined">search</span>
                <input className="search-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search skills..." />
              </div>
            </div>
            <div className="filter-row">
              {(["all", "linked", "missing", "conflicts"] as Filter[]).map((item) => (
                <button key={item} className={`filter-chip ${filter === item ? "active" : ""} ${item}`} onClick={() => setFilter(item)}>
                  {item !== "all" ? <span className="dot" /> : null}{item[0].toUpperCase() + item.slice(1)}
                </button>
              ))}
              <button className="filter-chip" onClick={() => setSelectedSkills(filteredSkills.map((skill) => skill.relativePath))}>Select visible</button>
              <button className="filter-chip" onClick={() => setSelectedSkills([])}>Clear</button>
            </div>
          </div>

          <div className="table-header">
            <div className="check-cell"><input className="row-checkbox" type="checkbox" checked={filteredSkills.length > 0 && filteredSkills.every((skill) => selectedSkills.includes(skill.relativePath))} onChange={() => setSelectedSkills(filteredSkills.every((skill) => selectedSkills.includes(skill.relativePath)) ? [] : filteredSkills.map((skill) => skill.relativePath))} /></div>
            <div>Skill Name</div>
            <div>Status</div>
            <div>Definition</div>
            <div>Source Path</div>
          </div>

          <div className="skill-list">
            {filteredSkills.length === 0 ? (
              <div className="empty-preview">No skills found. Choose a directory that contains folders with SKILL.md.</div>
            ) : filteredSkills.map((skill) => {
              const states = activeAgents.map((agentId) => stateFor(skill.relativePath, agentId));
              const status = primaryStatus(states);
              const selected = selectedSkills.includes(skill.relativePath);
              return (
                <label key={skill.relativePath} className={`skill-row ${selected ? "selected" : ""}`}>
                  <div className="check-cell"><input className="row-checkbox" type="checkbox" checked={selected} onChange={() => toggleSkill(skill.relativePath)} /></div>
                  <div className="skill-name-cell">
                    <span className="material-symbols-outlined">{selected ? "folder_open" : status === "broken-link" ? "broken_image" : "folder"}</span>
                    <span className="skill-title">{skill.name}</span>
                  </div>
                  <div className="status-cell">
                    {states.map((state, index) => <StatusBadge key={`${skill.relativePath}-${activeAgents[index]}`} status={state?.status ?? "missing"} />)}
                  </div>
                  <code className="manifest-badge">SKILL.md</code>
                  <code className="source-path" title={skill.relativePath}>{skill.relativePath}</code>
                </label>
              );
            })}
          </div>
        </main>

        <aside className="operation-panel">
          <div className="operation-title">
            <span className="material-symbols-outlined">play_circle</span>
            <h2>Operation Center</h2>
          </div>
          <div className="operation-scroll">
            <section>
              <div className="preview-heading">
                <span className="small-label">Action Preview</span>
                <code className="selected-pill">{selectedSkills.length} skills selected</code>
              </div>
              <div className="preview-stack">
                {previewStates.length === 0 ? <div className="empty-preview">Select skills to preview symlink destinations.</div> : previewStates.slice(0, 8).map((state) => (
                  <div key={`${state.agentId}-${state.skillRelativePath}`}>
                    <div className="flow-card">
                      <span className="flow-label">Source</span>
                      <code className="flow-path" title={state.sourcePath}>{state.sourcePath}</code>
                    </div>
                    <div className="flow-card target">
                      <span className="flow-label">Target ({state.agentId})</span>
                      <code className="flow-path" title={state.destinationPath}>{state.destinationPath}</code>
                      <span className={`flow-message ${isConflict(state.status) ? "warning" : ""}`}>{state.message}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="safety-card">
              <span className="material-symbols-outlined">health_and_safety</span>
              <div>
                <strong>Filesystem safety policy</strong>
                <p>Real directories are never overwritten. Unlink removes symlinks only; source skills stay untouched.</p>
              </div>
            </section>
            <section>
              <span className="small-label">Audit Log</span>
              <div className="audit-log">
                {log.slice(0, 12).map((line, index) => <code key={`${line}-${index}`}>{line}</code>)}
              </div>
            </section>
          </div>
          <div className="operation-actions">
            <button className="op-button" disabled={busy || !selectedSkills.length} onClick={() => operate("link", true)}><span className="material-symbols-outlined">science</span>Dry run</button>
            <button className="op-button primary" disabled={busy || !selectedSkills.length} onClick={() => operate("link")}><span className="material-symbols-outlined">add_link</span>Link selected skills</button>
            <button className="op-button danger" disabled={busy || !selectedSkills.length} onClick={() => operate("unlink")}><span className="material-symbols-outlined">link_off</span>Unlink selected</button>
          </div>
        </aside>
      </div>

      {pickerTarget && (
        <div className="modal-backdrop">
          <div className="picker">
            <div className="picker-head">
              <div>
                <h2 className="section-title">Choose {pickerTarget === "hub" ? "skills root" : "project"}</h2>
                <code>{browserPath}</code>
                <form className="manual-path-form" onSubmit={(event) => { event.preventDefault(); void browse(manualPath); }}>
                  <input value={manualPath} onChange={(event) => setManualPath(event.target.value)} placeholder="Enter absolute path or ~/path" />
                  <button className="browse-button" type="submit">Open path</button>
                </form>
              </div>
              <button className="icon-button" onClick={() => setPickerTarget(null)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <div className="picker-list">
              <button className="dir-row" onClick={() => browse(browserParent)}><span>..</span></button>
              {browserEntries.map((entry) => (
                <button key={entry.path} className="dir-row" onClick={() => browse(entry.path)}>
                  <span>{entry.name}</span>
                  {entry.isSymlink ? <small>symlink</small> : null}
                </button>
              ))}
            </div>
            <div className="picker-actions">
              <button onClick={applyPicker} className="op-button primary">Use this directory</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PathBox({ title, path, onBrowse, onApply }: { title: string; path: string; onBrowse: () => void; onApply: (path: string) => void | Promise<void> }) {
  const [draftPath, setDraftPath] = useState(path);

  useEffect(() => {
    setDraftPath(path);
  }, [path]);

  return <div className="path-box">
    <div className="path-top"><span className="path-label">{title}</span><span className="material-symbols-outlined valid-icon">check_circle</span></div>
    <form className="inline-path-form" onSubmit={(event) => { event.preventDefault(); void onApply(draftPath); }}>
      <input className="path-input" value={draftPath} onChange={(event) => setDraftPath(event.target.value)} title={draftPath} />
      <button className="browse-button" type="submit">Set</button>
    </form>
    <button className="browse-button" onClick={onBrowse}>Browse</button>
  </div>;
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`status-badge ${status}`} title={statusLabels[status] ?? status}>
    <span className="material-symbols-outlined">{statusIcons[status] ?? "info"}</span>
    {statusLabels[status] ?? status}
  </span>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
