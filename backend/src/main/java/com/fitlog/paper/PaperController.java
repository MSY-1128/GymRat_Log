package com.fitlog.paper;

import com.fitlog.auth.AuthUser;
import com.fitlog.paper.PubMedClient.AbstractSection;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
@RequestMapping("/api/v1/papers")
public class PaperController {

    private final PaperService service;

    public PaperController(PaperService service) {
        this.service = service;
    }

    /** 분야별 논문(PubMed). q는 선택(한국어 낱말 일부는 영어로 바꿔 찾음). */
    @GetMapping
    public PaperPage search(@AuthenticationPrincipal AuthUser user,
                            @RequestParam(defaultValue = "SPORTS") PaperCategory category,
                            @RequestParam(defaultValue = "")
                            @Size(max = PaperQuery.MAX_QUERY, message = "100자 이하로 입력해 주세요.") String q,
                            @RequestParam(defaultValue = "0") int page,
                            @RequestParam(defaultValue = "RECENT") PaperSort sort,
                            @RequestParam(defaultValue = "ALL") PaperEvidence evidence,
                            @RequestParam(defaultValue = "false") boolean freeFullText) {
        return service.search(user.id(), category, q, page, sort, evidence, freeFullText);
    }

    @GetMapping("/{pmid}/abstract")
    public AbstractResponse abstractOf(@PathVariable String pmid) {
        return new AbstractResponse(pmid, service.abstractOf(pmid));
    }

    /** 내가 스크랩한 논문(최근에 한 순서) */
    @GetMapping("/scraps")
    public List<PaperResponse> scraps(@AuthenticationPrincipal AuthUser user) {
        return service.scraps(user.id());
    }

    @PutMapping("/scraps/{pmid}")
    public PaperResponse scrap(@AuthenticationPrincipal AuthUser user, @PathVariable String pmid,
                               @RequestParam(required = false) PaperCategory category) {
        return service.scrap(user.id(), pmid, category);
    }

    @DeleteMapping("/scraps/{pmid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unscrap(@AuthenticationPrincipal AuthUser user, @PathVariable String pmid) {
        service.unscrap(user.id(), pmid);
    }

    public record AbstractResponse(String pmid, List<AbstractSection> sections) {
    }
}
