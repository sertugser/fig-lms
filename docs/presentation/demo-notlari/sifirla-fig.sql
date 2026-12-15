-- Personal demo notes (demo-rehberi-akis-2-ve-5.txt): puts the new system back to the start of flows 2 and 5.
-- student2 is enrolled only in CS101 and has not passed it; self enrolment is on in MATH101 and CS201.
-- sifirla.sh pipes it to psql in the fig-db container.
\set ON_ERROR_STOP on
begin;
delete from crs_user_enrolment e using crs_enrol_method m, crs_course c, idn_user u
 where e.method_id = m.id and m.course_id = c.id and e.user_id = u.id
   and u.username = 'student2' and c.shortname in ('CS201', 'MATH101');
delete from crs_role_assignment r using idn_user u, crs_course c
 where r.user_id = u.id and r.course_id = c.id and u.username = 'student2' and c.shortname in ('CS201', 'MATH101');
delete from adv_course_completion x using idn_user u where x.user_id = u.id and u.username = 'student2';
delete from adv_activity_completion x using idn_user u where x.user_id = u.id and u.username = 'student2';
delete from adv_criterion_mark x using idn_user u where x.user_id = u.id and u.username = 'student2';
delete from adv_approval_request x using idn_user u where x.student_id = u.id and u.username = 'student2';
delete from asg_grade x using idn_user u where x.user_id = u.id and u.username = 'student2';
delete from grd_grade x using idn_user u where x.user_id = u.id and u.username = 'student2';
update crs_enrol_method m set enabled = true, allow_new = true from crs_course c
 where m.course_id = c.id and m.method = 'SELF' and c.shortname in ('MATH101', 'CS201');
commit;
\echo 'Yeni sistem: student2 yalnız CS101''de, CS101 geçilmedi; MATH101 ve CS201''de kendi kendine kayıt açık.'
