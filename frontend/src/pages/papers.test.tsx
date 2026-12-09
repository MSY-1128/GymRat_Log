import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import type { Paper } from '../api/types';
import { createFakeServer, renderWithProviders } from '../test/utils';

const paper = (pmid: string, title: string, extra: Partial<Paper> = {}): Paper => ({
  pmid,
  title,
  authors: ['Kim A', 'Lee B', 'Park C'],
  authorCount: 5,
  journal: 'Nutrients',
  pubDate: '2025 Mar',
  year: 2025,
  doi: `10.3390/nu${pmid}`,
  tags: ['META_ANALYSIS', 'SYSTEMATIC_REVIEW'],
  hasAbstract: true,
  url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
  scrapped: false,
  category: null,
  scrappedAt: null,
  ...extra,
});

describe('논문', () => {
  it('lists papers by category with links, tags and abstracts', async () => {
    const { state } = createFakeServer();
    state.papers = [paper('111', 'Creatine and muscle.'), paper('222', 'Sprint study.', { tags: ['RCT'], doi: null })];
    state.papersTotal = 12345;
    state.abstracts['111'] = [
      { label: 'BACKGROUND', text: 'Protein matters.' },
      { label: 'RESULTS', text: 'Lean mass rose.' },
    ];
    renderWithProviders(<App />, '/papers');

    expect(await screen.findByText('12,345편')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /논문/ })).toHaveAttribute('href', '/papers');
    const first = screen.getByTestId('paper-111');
    const title = within(first).getByRole('link', { name: /Creatine and muscle/ });
    expect(title).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/111/');
    expect(title).toHaveAttribute('target', '_blank');
    expect(title).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(first).getByText(/Kim A, Lee B, Park C 외 2명/)).toBeInTheDocument();
    expect(within(first).getByText('메타분석')).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: /DOI/ })).toHaveAttribute('href', 'https://doi.org/10.3390/nu111');
    expect(within(screen.getByTestId('paper-222')).getByText('무작위 대조 시험')).toBeInTheDocument();
    expect(within(screen.getByTestId('paper-222')).queryByRole('link', { name: /DOI/ })).not.toBeInTheDocument();

    const toggle = within(first).getByRole('button', { name: '초록 보기' });
    await userEvent.click(toggle);
    expect(await within(first).findByText('Lean mass rose.')).toBeInTheDocument();
    expect(within(first).getByText('BACKGROUND')).toBeInTheDocument();
    expect(within(first).getByRole('button', { name: '초록 접기' })).toHaveAttribute('aria-expanded', 'true');

    // 다음 페이지
    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    await waitFor(() =>
      expect(state.calls.some((c) => c.path === '/papers' && c.method === 'GET')).toBe(true),
    );
    expect(await screen.findByText('2 / 1,000')).toBeInTheDocument();
  });

  it('searches within a category with filters and shows the translated query', async () => {
    const { state, fetchMock } = createFakeServer();
    state.papers = [paper('111', 'Intermittent fasting trial.')];
    state.papersSearchedAs = 'intermittent fasting';
    renderWithProviders(<App />, '/papers');

    await screen.findByTestId('paper-111');
    await userEvent.click(screen.getByRole('tab', { name: '영양' }));
    await userEvent.selectOptions(await screen.findByLabelText('연구 종류'), 'TRIALS');
    await userEvent.click(screen.getByLabelText('무료 전문만'));
    await userEvent.type(screen.getByRole('searchbox', { name: '검색어' }), '간헐적 단식{Enter}');

    expect(await screen.findByText(/‘intermittent fasting’\(으\)로 찾았어요/)).toBeInTheDocument();
    const last = new URL(String(fetchMock.mock.calls.at(-1)?.[0]), 'http://localhost');
    expect(last.pathname).toBe('/api/v1/papers');
    expect(Object.fromEntries(last.searchParams)).toEqual({
      category: 'NUTRITION',
      q: '간헐적 단식',
      page: '0',
      sort: 'RECENT',
      evidence: 'TRIALS',
      freeFullText: 'true',
    });
  });

  it('scraps a paper, lists it under 내 스크랩 and removes it', async () => {
    const { state } = createFakeServer();
    state.papers = [paper('111', 'Creatine and muscle.')];
    renderWithProviders(<App />, '/papers');

    const card = await screen.findByTestId('paper-111');
    await userEvent.click(within(card).getByRole('button', { name: '스크랩' }));
    expect(await within(card).findByRole('button', { name: '스크랩 취소' })).toHaveAttribute('aria-pressed', 'true');
    expect(state.calls.find((c) => c.method === 'PUT')?.path).toBe('/papers/scraps/111');
    expect(state.scraps[0]?.category).toBe('SPORTS');

    const scrapTab = screen.getByRole('tab', { name: /내 스크랩/ });
    await waitFor(() => expect(scrapTab).toHaveTextContent('1'));
    await userEvent.click(scrapTab);
    const saved = await screen.findByTestId('paper-111');
    expect(within(saved).getByText('스포츠·운동')).toBeInTheDocument();

    await userEvent.click(within(saved).getByRole('button', { name: '스크랩 취소' }));
    expect(await screen.findByText(/아직 스크랩한 논문이 없어요/)).toBeInTheDocument();
    expect(state.scraps).toHaveLength(0);
  });

  it('shows a clean message when PubMed is unavailable', async () => {
    const { state } = createFakeServer();
    state.failures.set('GET /papers', {
      count: 1,
      status: 502,
      body: { code: 'PUBMED_UNAVAILABLE', message: 'PubMed에서 논문을 가져오지 못했어요. 잠시 후 다시 시도해 주세요.', fieldErrors: {} },
    });
    state.papers = [paper('111', 'Creatine and muscle.')];
    renderWithProviders(<App />, '/papers');

    expect(await screen.findByText(/PubMed에서 논문을 가져오지 못했어요/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByTestId('paper-111')).toBeInTheDocument();
  });
});
