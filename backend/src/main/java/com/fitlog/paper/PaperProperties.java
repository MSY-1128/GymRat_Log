package com.fitlog.paper;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * PubMed(NCBI E-utilities) 설정. 키 없이도 쓸 수 있다(초당 3건). NCBI API 키를 넣으면 초당 10건.
 *
 * @param apiKey NCBI API 키(환경변수 NCBI_API_KEY, 선택)
 * @param tool   NCBI가 요청한 도구 이름(사용자 정보는 보내지 않는다)
 */
@ConfigurationProperties("fitlog.pubmed")
public record PaperProperties(
        String apiKey,
        @DefaultValue("https://eutils.ncbi.nlm.nih.gov/entrez/eutils") String baseUrl,
        @DefaultValue("fitlog") String tool,
        @DefaultValue("5s") Duration connectTimeout,
        @DefaultValue("15s") Duration readTimeout
) {

    public boolean hasKey() {
        return apiKey != null && !apiKey.isBlank();
    }
}
