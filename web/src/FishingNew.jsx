import { useCallback, useEffect, useRef, useState } from "react";
import axios from "./http";
import "@fontsource/ephesis/latin-400.css";
import "@fontsource/cormorant-garamond/300.css";
import "@fontsource/cormorant-garamond/300-italic.css";
import "./newlook.css";
import "./fishing-new.css";
import { fishSvg, rng, RARITY } from "./fishArt";
import { drawPond, drawTank, drawDive } from "./fishScene";

// 钓鱼 / 图鉴 / 鱼缸 三页。
//   你有自己的存档；图鉴和鱼缸能切「TA 的」看 AI 的。没钓到的鱼只有虚线，不剧透。
//   水面/潜水两种；一次 1/5/10 竿（瓶），稀有以上就停。潜水途中的大遗迹要选完才能做别的。
//   纸条扔进水里，AI 钓鱼时会捞到。

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const pad = (n) => String(n).padStart(2, "0");

export function Art({ name, no, dash, className = "" }) {
  return <span className={`nfi-art ${className}`} dangerouslySetInnerHTML={{ __html: fishSvg(name, no, dash) }} />;
}

/* —— 抛竿 —— */
function Pond({ rootRef, data, mode, onCast, onNeedBait, onRuin, busy, paused }) {
  const cv = useRef(null);
  const s = useRef({ state: "idle", since: 0, biteAt: 0, waitLen: 3000 });
  const [state, setState] = useState("idle");
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => { go("idle"); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (next, now = performance.now()) => {
    s.current.state = next; s.current.since = now;
    if (next === "wait") { s.current.waitLen = 2200 + Math.random() * 2600; s.current.biteAt = now + s.current.waitLen; }
    setState(next);
  };
  useEffect(() => {
    let raf = 0;
    const calm = still();
    const frame = (now) => {
      if (cv.current && rootRef.current) {
        if (modeRef.current === "dive") drawDive(cv.current, rootRef.current, s.current, now, calm);
        else {
          const next = drawPond(cv.current, rootRef.current, s.current, now, calm);
          if (next) go(next, now);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const press = () => {
    if (busy || paused) return;
    if (data.ruin) { onRuin(); return; }
    if (mode === "dive") {
      if (state !== "idle") return;
      if (!data.diveOpen) return;
      if (!data.oxygen) { onNeedBait(); return; }
      go("down");
      setTimeout(() => { go("idle"); onCast(); }, 1500);
      return;
    }
    if (state === "idle") {
      if (!data.baits.some((b) => b.have > 0)) onNeedBait();
      else go("fly");
    } else if (state === "bite") { go("idle"); onCast(); }
  };
  return (
    <>
      <canvas ref={cv} aria-hidden="true" />
      <button type="button" className={`nfi-cast ${state}`} onClick={press} disabled={busy || state === "fly" || state === "wait" || state === "down" || (!data.ruin && mode === "dive" && !data.diveOpen)}>
        {data.ruin ? "继续" : mode === "dive" ? (!data.diveOpen ? "未解锁" : state === "down" ? "……" : "下潜") : busy ? "收线" : { idle: "抛竿", fly: "……", wait: "等着", bite: "提竿" }[state]}
      </button>
    </>
  );
}

/* —— 漂在水面上的纸条瓶子（歪着、不对称地漂） —— */
const DRIFT = [[11, 43, -16], [55, 52, 11], [17, 69, -7]];
function Bottle() {
  return (
    <svg viewBox="0 0 48 24" aria-hidden="true">
      <path d="M6 7.5Q3 8 3 12.5T6 17.5L27 18C32 18 33 15.5 37 15.3H41V10H37C33 9.8 32 7 27 7Z" />
      <path d="M41 10.6h3.6v4.2H41" />
      <path className="paper" d="M10 10.2l15-.6v5l-15 .4Z" />
      <path className="tie" d="M17.5 9.9v5" />
      <path className="glint" d="M8 9.6q9-1 17-.6" />
    </svg>
  );
}

/* —— 鱼缸 —— */
function Tank({ rootRef, fish, onPick }) {
  const box = useRef(null), cv = useRef(null), els = useRef([]);
  const list = useRef([]);
  list.current = fish;
  useEffect(() => {
    let raf = 0, last = performance.now(), t = 0;
    const calm = still();
    const phase = new Map(); // 鱼 id → 游到哪了
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      if (!calm) t += dt;
      const tank = box.current;
      if (tank && cv.current && rootRef.current) {
        drawTank(cv.current, rootRef.current, t, dt, calm);
        const w = tank.clientWidth, h = tank.clientHeight, n = list.current.length;
        const lane = (h - 100) / Math.max(1, Math.min(n, 7));
        list.current.forEach((f, i) => {
          const el = els.current[i];
          if (!el) return;
          const r = rng(Number(f.id.slice(2)) + 3);
          let p = phase.get(f.id);
          if (p === undefined) p = r() * 2;
          if (!calm) p += (0.012 + r() * 0.014) * dt * 2.2;
          phase.set(f.id, p);
          const c = p % 2, fwd = c < 1, u = fwd ? c : 2 - c, e = u * u * (3 - 2 * u) * 0.7 + u * 0.3;
          el.style.transform = `translate(${4 + e * (w - 104)}px,${34 + lane * (i % 7) + (Math.floor(i / 7) * 23) % Math.max(1, lane) + Math.sin(t * 0.8 + i * 2) * 7}px)`;
          el.firstChild.style.transform = fwd ? "scaleX(-1)" : "none";
        });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="nfi-tank" ref={box}>
      <canvas ref={cv} aria-hidden="true" />
      {fish.map((f, i) => (
        <button type="button" key={f.id} className="nfi-swim" ref={(el) => { els.current[i] = el; }} onClick={() => onPick(f)}>
          <Art name={f.name} no={f.no} />
          <span>{f.nick || f.name}</span>
        </button>
      ))}
    </div>
  );
}

export default function FishingNew({ api = "" }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState(0);
  const [who, setWho] = useState("me");
  const [tankNo, setTankNo] = useState(0);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("top");
  const [times, setTimes] = useState(1);
  const [bait, setBait] = useState(() => { try { return localStorage.getItem("fishBait") || ""; } catch { return ""; } });
  const rootRef = useRef(null), dexRef = useRef(null);
  const timer = useRef(0);
  const lock = useRef(false);

  const say = useCallback((t) => {
    clearTimeout(timer.current);
    setToast(t);
    timer.current = setTimeout(() => setToast(""), 3200);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const take = (d) => { setData(d.state); if (d.state.gift) say(d.state.gift); };
  useEffect(() => {
    axios.get(`${api}/api/angling`, { timeout: 25000 }).then(({ data: d }) => take(d)).catch(() => setErr("鱼塘没连上，刷新一下页面"));
  }, [api]); // eslint-disable-line react-hooks/exhaustive-deps

  // 水里还漂着纸条时每半分钟看一眼，TA 捞走了瓶子就自己消失
  const afloat = !!data?.notes?.some((n) => !n.got);
  useEffect(() => {
    if (!afloat) return undefined;
    const t = setInterval(async () => {
      if (lock.current || document.hidden) return;
      try {
        const { data: d } = await axios.get(`${api}/api/angling`, { timeout: 25000 });
        if (!lock.current) take(d);
      } catch { /* 下回再看 */ }
    }, 30000);
    return () => clearInterval(t);
  }, [afloat, api]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (body) => {
    if (lock.current) return null;
    lock.current = true;
    setBusy(true);
    try {
      const { data: d } = await axios.post(`${api}/api/angling`, body, { timeout: 25000 });
      take(d);
      return d;
    } catch {
      say("没弄成，再点一次");
      return null;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const close = () => setSheet(null);
  const say1 = (d) => { if (d?.message) say(d.message.split("\n")[0]); };
  const expedition = (d) => {
    if (d.ruin) setSheet({ kind: "ruin", ...d.ruin, lines: d.got?.lines });
    else if (d.message) say(d.message.split("\n")[0]);
    else if (d.haul) setSheet({ kind: "haul", ...d.haul });
  };
  const cast = async () => {
    if (mode === "dive") {
      const d = await act({ act: "dive", times });
      if (d) expedition(d);
      return;
    }
    const d = await act({ act: "cast", bait, times });
    if (!d) return;
    if (d.haul || d.ruin) { expedition(d); return; }
    const c = d.cast;
    if (c.fish) setSheet({ kind: "catch", id: c.fish.id, first: c.fish.first, desc: c.fish.desc, latin: c.fish.latin, note: c.text, extra: c.extra });
    else setSheet({ kind: "miss", text: c.text, chest: c.chest });
  };

  /* —— 给 TA 看：写成一张纸条装瓶，AI 钓鱼时捞到 —— */
  const send = async (f) => {
    close();
    say1(await act({ act: "note", text: `我钓到一条${RARITY[f.r]}的${f.name}${f.nick ? `，给它取名叫「${f.nick}」` : ""}，${f.size}${f.unit}。` }));
  };

  const mine = who === "me";
  const src = data && (mine ? data : data.his);
  const found = src ? src.dex.filter((f) => f.name).length : 0;
  const total = data ? data.dex.length : 0;
  const myDex = data ? data.dex.filter((f) => f.name).length : 0;
  const allMine = data ? [...data.basket, ...data.tanks.flatMap((t) => t.fish)] : [];
  const byId = (id) => allMine.find((f) => f.id === id);
  const tankOf = (id) => (data ? data.tanks.findIndex((t) => t.fish.some((f) => f.id === id)) : -1);
  const tanks = src?.tanks || [];
  const tank = tanks[tankNo] || { name: "", fish: [] };
  const baitNow = data && (data.baits.find((b) => b.id === bait && b.have > 0) || data.baits.find((b) => b.have > 0));

  const chestRow = (c) => (
    <button type="button" key={c.uid} className="row chest" disabled={busy || (!c.key && data.points < c.cost)}
      onClick={async () => { const d = await act({ act: "open", uid: c.uid }); if (d) say(d.message.split("\n")[0]); }}>
      <span>{c.name}</span><small>{c.key ? "用钥匙打开" : `花 ${c.cost} 点打开`}</small>
    </button>
  );

  /* —— 底下弹出来的那张纸 —— */
  const renderSheet = () => {
    if (!sheet || !data) return null;
    if (sheet.kind === "miss") {
      const c = data.chests.find((x) => x.uid === sheet.chest);
      return <><p className="nfi-miss">{sheet.text}</p>{c && <div className="nfi-list">{chestRow(c)}</div>}</>;
    }

    if (sheet.kind === "catch" || sheet.kind === "fish") {
      const f = sheet.fish && !mine ? sheet.fish : byId(sheet.id);
      if (!f) return <p className="nfi-miss">这条鱼已经不在了。</p>;
      const d = (mine ? data : data.his).dex.find((x) => x.no === f.no) || {};
      const inTank = mine ? tankOf(f.id) : -1;
      return (
        <>
          <Art name={f.name} no={f.no} className="big" />
          <h3><span>{f.nick || f.name}</span><small>{f.nick ? `${f.name} · ` : ""}{RARITY[f.r]}{d.dive ? " · 水下" : ""}</small></h3>
          {d.latin && <div className="la">{d.latin}</div>}
          <p>{d.desc}</p>
          {sheet.note && <p className="ru">{sheet.note}</p>}
          <div className="st">
            <span>这条<b>{f.size}</b>{f.unit}</span>
            <span>值<b>{f.value}</b>点</span>
            {sheet.first && <span className="new">头一回钓到</span>}
            {sheet.extra > 0 && <span>另外多得 {sheet.extra} 条</span>}
          </div>
          {mine && (
            <>
              <div className="nfi-acts">
                <button type="button" className="main" onClick={() => send(f)}>给 TA 看</button>
                {inTank < 0
                  ? <button type="button" onClick={() => setSheet({ kind: "pick", id: f.id })}>放进鱼缸</button>
                  : <button type="button" onClick={async () => { say1(await act({ act: "tankTake", id: f.id })); close(); }}>捞回渔篓</button>}
                <button type="button" onClick={close}>收下</button>
              </div>
              <div className="nfi-acts sub">
                <button type="button" onClick={() => setSheet({ kind: "name", id: f.id, value: f.nick })}>取名</button>
                {inTank < 0 && <button type="button" onClick={async () => say1(await act({ act: "lock", id: f.id, on: !f.locked }))}>{f.locked ? "解锁" : "上锁"}</button>}
                {inTank < 0 && !f.locked && <button type="button" onClick={async () => { say1(await act({ act: "sell", id: f.id })); close(); }}>卖掉</button>}
              </div>
            </>
          )}
        </>
      );
    }

    if (sheet.kind === "haul") {
      return (
        <div className="nfi-list">
          <div className="head"><span>{sheet.title}</span><small>{sheet.side}</small></div>
          {sheet.stop && <p className="ru">{sheet.stop}</p>}
          {sheet.fish.map((f) => (
            <button type="button" key={f.id} className="fishrow" onClick={() => setSheet({ kind: "catch", id: f.id, first: f.first, desc: f.desc })}>
              <Art name={f.name} no={f.no} />
              <span>{f.name}<small>{RARITY[f.r]} · {f.size}{f.unit} · {f.value} 点</small></span>
              {f.first && <i className="new">头一回</i>}
            </button>
          ))}
          {sheet.lines.map((t, i) => <p key={i} className="ru">{t}</p>)}
          {data.chests.filter((c) => sheet.chests?.includes(c.uid)).map(chestRow)}
          {sheet.sum && <div className="st">{sheet.sum.map(([a, b]) => <span key={a}>{a}<b>{b}</b></span>)}</div>}
          <div className="nfi-acts"><button type="button" onClick={close}>收下</button></div>
        </div>
      );
    }

    if (sheet.kind === "ruin") {
      return (
        <div className="nfi-list">
          <div className="head"><span>{sheet.name}</span><small>余氧 {sheet.oxygen}</small></div>
          {sheet.lines?.map((t, i) => <p key={i} className="ru">{t}</p>)}
          <p>{sheet.intro}</p>
          {sheet.options.map((o, i) => (
            <button type="button" key={o.label} className="row" disabled={busy || o.cost > sheet.oxygen}
              onClick={async () => { const d = await act({ act: "choose", n: i + 1 }); if (d) expedition(d); }}>
              <span>{o.label}</span><small>{o.cost ? `耗 ${o.cost} 氧` : "不耗氧"}</small>
            </button>
          ))}
          <div className="nfi-acts"><button type="button" onClick={async () => { const d = await act({ act: "surface" }); if (d) expedition(d); }}>上浮回岸</button></div>
        </div>
      );
    }

    if (sheet.kind === "oxygen") {
      return (
        <div className="nfi-list">
          <div className="head"><span>氧气瓶 <em>×{data.oxygen}</em></span><small>{data.points} 点</small></div>
          <div className="goods">
            <span className="what"><span>一瓶潜一次</span><small>5 瓶八折，10 瓶七折</small></span>
            {[[1, 45], [5, 180], [10, 315]].map(([q, c]) => (
              <button type="button" key={q} className="buy" disabled={busy || data.points < c} onClick={async () => say1(await act({ act: "buy", bait: "oxygen", qty: q }))}>
                买{q}<small>{c}</small>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (sheet.kind === "species") {
      const d = src.dex.find((x) => x.no === sheet.no);
      return (
        <>
          <Art name={d.name} no={d.no} className="big" />
          <h3><span>{d.name}</span><small>{RARITY[d.r]}{d.dive ? " · 水下" : ""}</small></h3>
          {d.latin && <div className="la">{d.latin}</div>}
          {d.where && <div className="wh">{d.where} · {d.when}</div>}
          <p>{d.desc}</p>
          {d.feel && <p className="feel">{d.feel}</p>}
          {d.rumor && <p className="ru">{d.rumor}</p>}
          <div className="st"><span>钓到<b>{d.count}</b>次</span><span>最大<b>{d.max}</b>{d.unit}</span></div>
          {mine && <div className="nfi-acts"><button type="button" className="main" onClick={() => send({ name: d.name, r: d.r, size: d.max, unit: d.unit })}>给 TA 看</button></div>}
        </>
      );
    }

    if (sheet.kind === "pick") {
      return (
        <div className="nfi-list">
          {data.tanks.map((t, i) => (
            <button type="button" key={i} className="row" disabled={t.fish.length >= 20 || busy}
              onClick={async () => { say1(await act({ act: "tankPut", id: sheet.id, tank: String(i + 1) })); close(); }}>
              <span>{t.name}</span><small>{t.fish.length} / 20</small>
            </button>
          ))}
        </div>
      );
    }

    if (sheet.kind === "name" || sheet.kind === "tankName") {
      const submit = async (e) => {
        e.preventDefault();
        if (!sheet.value.trim()) return;
        const d = await act(sheet.kind === "name" ? { act: "name", id: sheet.id, name: sheet.value } : { act: "tankName", tank: String(sheet.no + 1), name: sheet.value });
        say1(d);
        if (d) close();
      };
      return (
        <form className="nfi-name" onSubmit={submit}>
          <input autoFocus maxLength={12} value={sheet.value} placeholder={sheet.kind === "name" ? "给它起个名字" : "给鱼缸起个名字"}
            onChange={(e) => setSheet({ ...sheet, value: e.target.value })} />
          <button type="submit" disabled={busy}>好</button>
        </form>
      );
    }

    if (sheet.kind === "note") {
      const submit = async (e) => {
        e.preventDefault();
        if (!sheet.value.trim()) return;
        const d = await act({ act: "note", text: sheet.value });
        say1(d);
        if (d) setSheet({ kind: "note", value: d.message?.startsWith("扔进") ? "" : sheet.value });
      };
      return (
        <div className="nfi-list">
          <form className="nfi-note" onSubmit={submit}>
            <textarea rows={1} ref={(el) => { if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }} maxLength={100} value={sheet.value} placeholder="写点什么，让 TA 钓鱼时捞到" onChange={(e) => setSheet({ ...sheet, value: e.target.value })} />
            <button type="submit" disabled={busy || !sheet.value.trim()}>扔进水里</button>
          </form>
          {data.notes?.map((n, i) => (
            <div key={i} className={`note${n.got ? "" : " afloat"}`}>
              <p>{n.text}</p>
              <small>{n.got ? `TA ${n.got} 捞到了` : "还漂着"}</small>
            </div>
          ))}
        </div>
      );
    }

    if (sheet.kind === "bait") {
      return (
        <div className="nfi-list">
          <div className="head"><span>鱼饵</span><small>{data.points} 点</small></div>
          {data.baits.map((b) => (
            <div key={b.id} className="goods">
              <button type="button" className={`what${baitNow?.id === b.id ? " on" : ""}`} disabled={!b.have}
                onClick={() => { setBait(b.id); try { localStorage.setItem("fishBait", b.id); } catch { /* 隐私模式忽略 */ } }}>
                <span>{b.name} <em>×{b.have}</em></span><small>{b.desc}</small>
              </button>
              {[1, 10].map((q) => (
                <button type="button" key={q} className="buy" disabled={busy || data.points < b.cost * q} onClick={async () => say1(await act({ act: "buy", bait: b.id, qty: q }))}>
                  买{q}<small>{b.cost * q}</small>
                </button>
              ))}
            </div>
          ))}
        </div>
      );
    }

    if (sheet.kind === "place") {
      return (
        <div className="nfi-list">
          <div className="head"><span>钓点</span><small>{data.points} 点</small></div>
          {data.locations.map((l) => (
            <button type="button" key={l.id} className={`row${l.here ? " on" : ""}`} disabled={busy || l.here || (!l.open && data.points < l.cost)}
              onClick={async () => { const d = await act({ act: "goto", loc: l.id }); if (d) { close(); say(`到了${d.state.place}`); } }}>
              <span>{l.name}</span>
              <small>{l.open ? (l.quiet ? "这一季冷清" : l.left ? `还有 ${l.left} 种没见过` : "这一季钓齐了") : `${l.cost} 点开`}</small>
            </button>
          ))}
        </div>
      );
    }

    if (sheet.kind === "basket") {
      const sellable = data.basket.filter((f) => !f.locked);
      return (
        <div className="nfi-list">
          <div className="head"><span>渔篓</span><small>{data.points} 点</small></div>
          {!data.basket.length && !data.items.length && !data.chests.length && <p className="nfi-miss">空空的。</p>}
          {data.chests.map(chestRow)}
          {data.items.map((it) => (
            <button type="button" key={it.id} className="row" disabled={busy || !it.sellable} onClick={async () => say1(await act({ act: "sellItem", id: it.id }))}>
              <span>{it.name} ×{it.n}</span><small>{it.sellable ? `卖 ${it.value * it.n}` : "留着用"}</small>
            </button>
          ))}
          {[...data.basket].reverse().map((f) => (
            <button type="button" key={f.id} className="fishrow" onClick={() => setSheet({ kind: "fish", id: f.id })}>
              <Art name={f.name} no={f.no} />
              <span>{f.nick || f.name}<small>{f.size}{f.unit} · {f.value} 点</small></span>
              {f.locked && <i>锁着</i>}
            </button>
          ))}
          {sellable.length > 0 && (
            <div className="nfi-acts">
              <button type="button" disabled={busy} onClick={async () => {
                if (!sheet.sure) { setSheet({ ...sheet, sure: true }); return; }
                say1(await act({ act: "sell", all: true }));
                setSheet({ kind: "basket" });
              }}>{sheet.sure ? `再点一下，卖掉 ${sellable.length} 条` : "没锁的全卖掉"}</button>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="screen-page nl nfi" ref={rootRef}>
      <header>
        <h1>{["Angling", "Atlas", "Aquarium"][tab]}</h1>
        {data && <div className="count">{tab === 0 ? myDex : found}<small> / {total}</small></div>}
      </header>
      <nav role="tablist">
        {["钓鱼", "图鉴", "鱼缸"].map((t, i) => (
          <button type="button" role="tab" key={t} aria-selected={tab === i} onClick={() => { close(); setTab(i); }}>{t}</button>
        ))}
        {tab > 0 && (
          <span className="who">
            {[["me", "我的"], ["him", "TA 的"]].map(([k, t]) => (
              <button type="button" key={k} aria-selected={who === k} onClick={() => { close(); setWho(k); }}>{t}</button>
            ))}
          </span>
        )}
      </nav>
      <main>
        {err && <p className="nfi-miss">{err}</p>}
        {data && tab === 0 && (
          <div className="nfi-pond">
            <Pond rootRef={rootRef} data={{ ...data }} mode={mode} busy={busy} paused={!!sheet} onCast={cast} onNeedBait={() => setSheet({ kind: mode === "dive" ? "oxygen" : "bait" })} onRuin={() => setSheet({ kind: "ruin", ...data.ruin })} />
            {mode === "top" && data.notes?.filter((n) => !n.got).slice(0, 3).map((n, i) => (
              <button type="button" key={i} className="drift" aria-label="看漂着的纸条" style={{ left: `${DRIFT[i][0]}%`, top: `${DRIFT[i][1]}%`, "--tilt": `${DRIFT[i][2]}deg`, animationDelay: `${-i * 1.7}s` }} onClick={() => setSheet({ kind: "note", value: "" })}>
                <Bottle />
              </button>
            ))}
            <span className="seg mode">
              {[["top", "水面"], ["dive", "潜水"]].map(([k, t]) => (
                <button type="button" key={k} aria-selected={mode === k} onClick={() => setMode(k)}>{t}</button>
              ))}
            </span>
            {mode === "dive" && !data.diveOpen
              ? <span className="frags">藏宝图{Array.from({ length: data.need }, (_, i) => <i key={i} className={i < data.have ? "on" : ""} />)}<small>{data.have} / {data.need} · 在水面钓能捞到</small></span>
              : (
                <span className="seg times">
                  {[1, 5, 10].map((n) => (
                    <button type="button" key={n} aria-selected={times === n} onClick={() => setTimes(n)}>{n}</button>
                  ))}
                  <em>{mode === "dive" ? "瓶" : "竿"}</em>
                </span>
              )}
            <button type="button" className="place" onClick={() => setSheet({ kind: "place" })}>{data.place} · {data.season}</button>
            <span className="pts">{data.points} 点</span>
            <button type="button" className="slip" onClick={() => setSheet({ kind: "note", value: "" })}>纸条</button>
            <button type="button" className="side left" onClick={() => setSheet({ kind: "basket" })}>渔篓<small>{data.basket.length || ""}</small></button>
            {mode === "dive"
              ? <button type="button" className="side right" onClick={() => setSheet({ kind: "oxygen" })}>氧气<small>{data.oxygen}</small></button>
              : <button type="button" className="side right" onClick={() => setSheet({ kind: "bait" })}>鱼饵<small>{baitNow ? baitNow.have : 0}</small></button>}
          </div>
        )}
        {data && tab === 1 && (
          <div className="nfi-dex" ref={dexRef}>
            {Object.keys(RARITY).map((k) => {
              const g = src.dex.filter((f) => f.r === k);
              if (!g.length) return null;
              const have = g.filter((f) => f.name);
              return (
                <section key={k}>
                  <h2>{RARITY[k]}<i /><b>{have.length} / {g.length}</b></h2>
                  <div className="grid">
                    {have.map((f) => (
                      <button type="button" className="cell" key={f.no} onClick={() => setSheet({ kind: "species", no: f.no })}>
                        <Art name={f.name} no={f.no} />
                        <span className="nm">{f.name}</span>
                        <span className="no">No. {pad(f.no)}</span>
                      </button>
                    ))}
                    {g.filter((f) => !f.name).map((f) => (
                      <div className="cell un" key={f.no}>
                        <Art dash no={f.no} />
                        <span className="no">No. {pad(f.no)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
        {data && tab === 2 && (
          <>
            <div className="nfi-tanks" role="tablist">
              {tanks.map((t, i) => (
                <button type="button" role="tab" key={i} aria-selected={tankNo === i} onClick={() => setTankNo(i)}>{t.name}<small> {t.fish.length}</small></button>
              ))}
            </div>
            <Tank key={`${who}-${tankNo}`} rootRef={rootRef} fish={tank.fish} onPick={(f) => setSheet({ kind: "fish", id: f.id, fish: f })} />
            {mine && <button type="button" className="nfi-rename" onClick={() => setSheet({ kind: "tankName", no: tankNo, value: "" })}>改缸名</button>}
          </>
        )}
      </main>
      {sheet && <button type="button" className="nfi-veil" aria-label="收起" onClick={close} />}
      {sheet && <div className="nfi-sheet" role="dialog">{renderSheet()}</div>}
      {toast && <div className="nfi-toast" role="status">{toast}</div>}
    </div>
  );
}
