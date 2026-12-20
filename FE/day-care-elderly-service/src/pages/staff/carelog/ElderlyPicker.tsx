import { useState } from "react";
import { Lock, Search, X } from "lucide-react";
import { initialsOf } from "./shared";
import type { CareLogContext } from "./useCareLog";

const COLLAPSED_COUNT = 8;

/** Khung cụ trong ca trực: luôn hiện avatar + tên các cụ của nhân viên; ô tìm nhỏ để lọc; danh sách dài thì có nút "Hiện thêm". */
export default function ElderlyPicker({ c }: { c: CareLogContext }) {
  const { elderly, visibleElderly, searchRef, search, setSearch, loadingPeople, personStats, setSelectedId, setNotice, selectedId } = c;
  const [expanded, setExpanded] = useState(false);
  const keyword = search.trim();
  const list = expanded ? visibleElderly : visibleElderly.slice(0, COLLAPSED_COUNT);
  const hidden = visibleElderly.length - list.length;
  const pick = (id: number) => { setSelectedId(id); setNotice(""); setSearch(""); (document.activeElement as HTMLElement | null)?.blur(); };
  return (
    <section aria-label="Cụ trong ca trực" className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800">Cụ trong ca trực <span className="font-normal text-slate-500">· {elderly.length} cụ</span></h3>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input ref={searchRef} type="text" value={search} onChange={(event) => { setSearch(event.target.value); setExpanded(false); }} onKeyDown={(event) => { if (event.key === "Escape") { setSearch(""); event.currentTarget.blur(); } }} placeholder="Tìm cụ ( / )" aria-label="Tìm người cao tuổi" className="h-8 w-44 rounded-lg border border-slate-300 bg-white pl-8 pr-7 text-xs outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600" />
          {search && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => { setSearch(""); searchRef.current?.focus(); }} className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"><X aria-hidden className="h-3.5 w-3.5" /></button>}
        </div>
      </div>
      {loadingPeople ? <p className="mt-2 text-sm text-slate-500">Đang tải danh sách...</p> : elderly.length === 0 ? <p className="mt-2 text-sm text-slate-500">Chưa có cụ nào trong ca trực hôm nay.</p> : visibleElderly.length === 0 ? <p className="mt-2 text-sm text-slate-500">Không tìm thấy cụ nào tên "{keyword}".</p> :
        <>
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-2">{list.map((person) => {
            const stat = personStats.get(person.elderlyId);
            const warn = (stat?.warn ?? 0) > 0 && !person.isClosed;
            const selected = selectedId === person.elderlyId;
            return <li key={person.elderlyId}><button type="button" onClick={() => pick(person.elderlyId)} aria-current={selected ? "true" : undefined} className="flex w-24 flex-col items-center gap-1 rounded-lg p-1 text-center hover:bg-slate-50">
              <span className={`relative flex h-11 w-11 items-center justify-center rounded-full text-sm font-semibold ${selected ? "bg-teal-50 text-teal-800 ring-2 ring-teal-600" : "bg-slate-100 text-slate-700 ring-1 ring-slate-300"}`}>{initialsOf(person.fullName)}
                {warn && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-rose-500" />}
                {person.isClosed && <Lock aria-hidden className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-white p-0.5 text-slate-400" />}
              </span>
              <span className="text-xs font-medium leading-tight text-slate-800">{person.fullName}</span>
            </button></li>; })}</ul>
          {(hidden > 0 || expanded) && visibleElderly.length > COLLAPSED_COUNT && <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-2 text-xs font-medium text-teal-700 hover:underline">{expanded ? "Thu gọn" : `Hiện thêm ${hidden} cụ`}</button>}
        </>}
    </section>
  );
}
