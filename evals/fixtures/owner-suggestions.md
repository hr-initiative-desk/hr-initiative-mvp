# Owner suggestion fixtures

HR reviewers edit this file; `src/lib/people/suggest.test.ts` reads it. Every person and fact here is fictional.
The suggestion reads only a card's words and area and each profile's title and areas. It never reads workload, tenure,
history or anything a person did, so none of those columns exist here.

## Profiles

| Name | Title | Areas | Start |
|---|---|---|---|
| Sam Okafor | Head of People | ER, OPS | 2019-03-04 |
| Dana Reyes | Benefits partner | TR | 2021-08-16 |
| Priya Shah | Payroll specialist | PY | 2022-01-10 |
| Jordan Kim | Onboarding coordinator | ON | 2023-06-05 |
| Elena Park | Recruiter | TA | 2024-02-12 |
| Ravi Patel | IT partner | OFF | 2020-11-02 |
| Maya Chen | Employment counsel | ER | 2018-05-21 |
| Noor Haddad | Learning and culture lead | PD, EX | 2022-09-12 |
| Theo Grant | Compensation analyst | |  |

## Cases

Expected is a name, `tie: A, B` (no one suggested, both shown), or `none`. Owner is the name the notes gave, if any.

| # | Card | Area | Owner | Expected | Why |
|---|---|---|---|---|---|
| 1 | Order laptops for the four January starts | ON | | Jordan Kim | Only person who owns Onboarding |
| 2 | Book manager training on writing fair reviews | PD | | Noor Haddad | Owns People development |
| 3 | Set a date to publish the new handbook | EX | | Noor Haddad | Owns Employee experience |
| 4 | Finish the benefits FAQ | TR | Dana Reyes | none | The notes already named an owner |
| 5 | Draft the harassment policy refresh | ER | | tie: Maya Chen, Sam Okafor | Two people own Employee relations and no title decides it |
| 6 | Ask employment counsel to review the arbitration clause | ER | | Maya Chen | Two own the area; only one title matches the card |
| 7 | Refresh the compensation bands for support roles | PY | | Priya Shah | Area wins over a title match elsewhere |
| 8 | Update the compensation survey answers | Wellbeing week | | Theo Grant | No one owns the custom area; one title matches |
| 9 | Plan the team offsite | Wellbeing week | | none | No area owner and no title match |
| 10 | Book interview panels for the support roles | ta | | Elena Park | Area codes match in any case |
