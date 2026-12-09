package com.fitlog.paper;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaperScrapRepository extends JpaRepository<PaperScrap, PaperScrap.Key> {

    @Query("select s from PaperScrap s where s.userId = :userId order by s.createdAt desc")
    List<PaperScrap> findMine(@Param("userId") Long userId);

    @Query("select s.pmid from PaperScrap s where s.userId = :userId and s.pmid in :pmids")
    Set<String> findScrapped(@Param("userId") Long userId, @Param("pmids") Collection<String> pmids);

    @Modifying
    @Query("delete from PaperScrap s where s.userId = :userId and s.pmid = :pmid")
    int remove(@Param("userId") Long userId, @Param("pmid") String pmid);
}
