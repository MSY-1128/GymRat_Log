package com.fitlog.paper;

import java.util.List;

/**
 * @param totalElements PubMed 검색 결과 수
 * @param totalPages    넘겨 볼 수 있는 쪽 수(PubMed는 앞 10,000건까지만 넘겨 볼 수 있다)
 * @param searchedAs    한국어 낱말을 영어로 바꿔 찾았으면 실제 검색어, 아니면 null
 */
public record PaperPage(List<PaperResponse> items, int page, int size, int totalElements, int totalPages,
                        String searchedAs) {
}
