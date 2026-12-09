import { type FormEvent, useId, useState } from 'react';
import { usePaperAbstract, usePapers, usePaperScraps, useToggleScrap } from '../api/hooks';
import type { Paper, PaperCategory, PaperEvidence, PaperSearch, PaperSort, PaperTag } from '../api/types';
import { Empty, ErrorState, errorMessage, Loading } from '../components/QueryState';
import ui from '../styles/ui.module.css';
import styles from './PapersPage.module.css';

type Tab = PaperCategory | 'SCRAPS';

const TABS: { value: Tab; label: string; hint: string }[] = [
  { value: 'SPORTS', label: '스포츠·운동', hint: '운동·근력 훈련·체력·경기력' },
  { value: 'MEDICINE', label: '의학', hint: '스포츠의학·비만·대사증후군·당뇨·심혈관·근감소증·부상' },
  { value: 'NUTRITION', label: '영양', hint: '식단·보충제·단백질·열량 섭취·스포츠 영양' },
  { value: 'SCRAPS', label: '내 스크랩', hint: '' },
];

const CATEGORY_LABEL: Record<PaperCategory, string> = { SPORTS: '스포츠·운동', MEDICINE: '의학', NUTRITION: '영양' };

const TAG_LABEL: Record<PaperTag, string> = {
  META_ANALYSIS: '메타분석',
  SYSTEMATIC_REVIEW: '체계적 문헌고찰',
  REVIEW: '리뷰',
  RCT: '무작위 대조 시험',
  CLINICAL_TRIAL: '임상시험',
  GUIDELINE: '진료지침',
};

const countFmt = new Intl.NumberFormat('ko-KR');

/** 논문 탭: PubMed에서 분야별 논문을 찾아보고 스크랩한다. */
export function PapersPage() {
  const [tab, setTab] = useState<Tab>('SPORTS');
  const scraps = usePaperScraps();
  const tabsId = useId();

  return (
    <div className={ui.page}>
      <div className={ui.pageHeader}>
        <div>
          <h1 className={ui.title}>논문</h1>
          <p className={ui.subtitle}>
            스포츠·의학·영양 논문을 PubMed(미국 국립의학도서관)에서 찾아봐요. 마음에 드는 논문은 스크랩해 두고 다시
            볼 수 있어요.
          </p>
        </div>
      </div>

      <div className={ui.segments} role="tablist" aria-label="논문 분야" id={tabsId}>
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`${tabsId}-${t.value}`}
            aria-controls={`${tabsId}-panel`}
            className={ui.segment}
            aria-selected={tab === t.value}
            tabIndex={tab === t.value ? 0 : -1}
            data-tab={t.value}
            onClick={() => setTab(t.value)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              const i = TABS.findIndex((x) => x.value === tab);
              const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
              if (!next) return;
              setTab(next.value);
              (e.currentTarget.parentElement?.querySelector(`[data-tab="${next.value}"]`) as HTMLElement | null)?.focus();
            }}
          >
            {t.label}
            {t.value === 'SCRAPS' && scraps.isSuccess && scraps.data.length > 0 && (
              <span className={styles.count}>{scraps.data.length}</span>
            )}
          </button>
        ))}
      </div>

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`}>
        {tab === 'SCRAPS' ? <ScrapList /> : <CategorySearch key={tab} category={tab} />}
      </div>

      <p className={styles.disclaimer}>
        논문은 영어 원문이며 PubMed의 서지 정보·초록을 그대로 보여 줘요. 연구 결과는 대상·조건에 따라 다를 수 있고
        의료적 판단을 대신하지 않아요.
      </p>
    </div>
  );
}

function CategorySearch({ category }: { category: PaperCategory }) {
  const [text, setText] = useState('');
  const [search, setSearch] = useState<PaperSearch>({
    category,
    q: '',
    page: 0,
    sort: 'RECENT',
    evidence: 'ALL',
    freeFullText: false,
  });
  const papers = usePapers(search);
  const ids = useId();
  const hint = TABS.find((t) => t.value === category)?.hint;

  const update = (patch: Partial<PaperSearch>) => setSearch((s) => ({ ...s, page: 0, ...patch }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    update({ q: text.trim() });
  };
  const goPage = (page: number) => {
    setSearch((s) => ({ ...s, page }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className={`${ui.card} ${styles.panel}`} aria-label={`${CATEGORY_LABEL[category]} 논문`}>
      <p className={styles.scope}>범위: {hint}</p>
      <form className={styles.searchRow} role="search" onSubmit={submit}>
        <label htmlFor={`${ids}-q`} className={styles.srOnly}>
          검색어
        </label>
        <input
          id={`${ids}-q`}
          type="search"
          className={ui.input}
          value={text}
          maxLength={100}
          placeholder="예: creatine, 근비대, 간헐적 단식"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={ui.secondary}>
          검색
        </button>
      </form>
      <div className={styles.filters}>
        <label className={styles.filter}>
          정렬
          <select
            className={ui.input}
            value={search.sort}
            onChange={(e) => update({ sort: e.target.value as PaperSort })}
          >
            <option value="RECENT">최신순</option>
            <option value="RELEVANCE">관련도순</option>
          </select>
        </label>
        <label className={styles.filter}>
          연구 종류
          <select
            className={ui.input}
            value={search.evidence}
            onChange={(e) => update({ evidence: e.target.value as PaperEvidence })}
          >
            <option value="ALL">전체</option>
            <option value="REVIEWS">리뷰·메타분석</option>
            <option value="TRIALS">무작위 대조 시험</option>
          </select>
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={search.freeFullText}
            onChange={(e) => update({ freeFullText: e.target.checked })}
          />
          무료 전문만
        </label>
      </div>

      {papers.isPending ? (
        <Loading label="PubMed에서 논문을 찾는 중…" />
      ) : papers.isError ? (
        <ErrorState error={papers.error} onRetry={() => papers.refetch()} />
      ) : (
        <>
          <p className={styles.resultLine} aria-live="polite">
            {papers.data.totalElements > 0 ? `${countFmt.format(papers.data.totalElements)}편` : '찾은 논문이 없어요'}
            {papers.data.searchedAs && (
              <span className={styles.searchedAs}> · ‘{papers.data.searchedAs}’(으)로 찾았어요</span>
            )}
            {papers.isFetching && <span className={styles.searchedAs}> · 불러오는 중…</span>}
          </p>
          {papers.data.items.length === 0 ? (
            <Empty>검색어를 바꾸거나 영어로 찾아보세요.</Empty>
          ) : (
            <ul className={styles.list}>
              {papers.data.items.map((p) => (
                <PaperCard key={p.pmid} paper={p} category={category} />
              ))}
            </ul>
          )}
          {papers.data.totalPages > 1 && (
            <nav className={styles.pager} aria-label="논문 페이지">
              <button
                type="button"
                className={`${ui.secondary} ${ui.small}`}
                disabled={search.page === 0 || papers.isFetching}
                onClick={() => goPage(search.page - 1)}
              >
                이전
              </button>
              <span className="num">
                {countFmt.format(search.page + 1)} / {countFmt.format(papers.data.totalPages)}
              </span>
              <button
                type="button"
                className={`${ui.secondary} ${ui.small}`}
                disabled={search.page + 1 >= papers.data.totalPages || papers.isFetching}
                onClick={() => goPage(search.page + 1)}
              >
                다음
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

function ScrapList() {
  const scraps = usePaperScraps();
  return (
    <section className={`${ui.card} ${styles.panel}`} aria-label="내가 스크랩한 논문">
      {scraps.isPending ? (
        <Loading />
      ) : scraps.isError ? (
        <ErrorState error={scraps.error} onRetry={() => scraps.refetch()} />
      ) : scraps.data.length === 0 ? (
        <Empty>아직 스크랩한 논문이 없어요. 분야 탭에서 ☆ 스크랩을 눌러 보세요.</Empty>
      ) : (
        <ul className={styles.list}>
          {scraps.data.map((p) => (
            <PaperCard key={p.pmid} paper={p} category={p.category} showCategory />
          ))}
        </ul>
      )}
    </section>
  );
}

function PaperCard({
  paper,
  category,
  showCategory = false,
}: {
  paper: Paper;
  category: PaperCategory | null;
  showCategory?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const abstract = usePaperAbstract(paper.pmid, open);
  const toggle = useToggleScrap();
  const abstractId = useId();
  const more = paper.authorCount - paper.authors.length;

  return (
    <li className={styles.paper} data-testid={`paper-${paper.pmid}`}>
      <div className={styles.paperHead}>
        <a className={styles.paperTitle} href={paper.url} target="_blank" rel="noopener noreferrer" lang="en">
          {paper.title}
          <span className={styles.srOnly}> (PubMed, 새 창)</span>
        </a>
        <button
          type="button"
          className={`${styles.scrap} ${paper.scrapped ? styles.scrapOn : ''}`}
          aria-pressed={paper.scrapped}
          aria-label={paper.scrapped ? '스크랩 취소' : '스크랩'}
          disabled={toggle.isPending}
          onClick={() => toggle.mutate({ paper, category })}
        >
          <span aria-hidden="true">{paper.scrapped ? '★' : '☆'}</span>
          {paper.scrapped ? '스크랩됨' : '스크랩'}
        </button>
      </div>
      <p className={styles.meta}>
        {paper.authors.length > 0 && (
          <>
            {paper.authors.join(', ')}
            {more > 0 && ` 외 ${more}명`}
            {' · '}
          </>
        )}
        {paper.journal && <i>{paper.journal}</i>}
        {paper.year != null && ` · ${paper.year}`}
      </p>
      {(paper.tags.length > 0 || showCategory) && (
        <p className={styles.tags}>
          {showCategory && paper.category && <span className={styles.tagCategory}>{CATEGORY_LABEL[paper.category]}</span>}
          {paper.tags.map((t) => (
            <span key={t} className={styles.tag} data-tag={t}>
              {TAG_LABEL[t]}
            </span>
          ))}
        </p>
      )}
      {toggle.isError && (
        <p className={ui.formError} role="alert">
          {errorMessage(toggle.error)}
        </p>
      )}
      <div className={styles.links}>
        {paper.hasAbstract && (
          <button
            type="button"
            className={ui.linkButton}
            aria-expanded={open}
            aria-controls={abstractId}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? '초록 접기' : '초록 보기'}
          </button>
        )}
        {paper.doi && (
          <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noopener noreferrer" className={styles.doi}>
            DOI
            <span className={styles.srOnly}> (새 창)</span>
          </a>
        )}
        <span className={styles.pmid}>PMID {paper.pmid}</span>
      </div>
      {open && (
        <div id={abstractId} className={styles.abstract}>
          {abstract.isPending ? (
            <Loading label="초록을 불러오는 중…" />
          ) : abstract.isError ? (
            <ErrorState error={abstract.error} onRetry={() => abstract.refetch()} />
          ) : abstract.data.sections.length === 0 ? (
            <p lang="ko">초록이 없어요.</p>
          ) : (
            abstract.data.sections.map((s, i) => (
              <p key={i} lang="en">
                {s.label && <strong className={styles.abstractLabel}>{s.label}</strong>}
                {s.text}
              </p>
            ))
          )}
        </div>
      )}
    </li>
  );
}
