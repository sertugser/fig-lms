#!/usr/bin/env python3
"""Writes src/test/resources/moodle-sample.sql from the running Moodle of infra/ (moodle-db).

Run from the repository root after loading the sample data:  python3 infra/migration/make-test-fixture.py
Only the tables and columns that MoodleImport and Verify read are copied; add a column here when they read a new one.
"""
import subprocess, json, sys
T = {
 "config": ("name,value", "name IN ('siteadmins','siteguest')"),
 "role": ("id,shortname", None),
 "user": ("id,username,firstname,lastname,email,suspended,deleted,timecreated,auth,mnethostid", None),
 "course_categories": ("id,name,idnumber,parent,depth,sortorder,visible,visibleold", None),
 "course": ("id,category,fullname,shortname,idnumber,startdate,enddate,visible,showgrades,timecreated,format", None),
 "enrol": ("id,enrol,courseid,status,roleid,enrolperiod,enrolstartdate,enrolenddate,password,customint3,customint6", None),
 "user_enrolments": ("id,enrolid,userid,status,timestart,timeend,timecreated,modifierid", None),
 "role_assignments": ("id,roleid,userid,contextid", None),
 "context": ("id,contextlevel,instanceid", "id IN (SELECT contextid FROM mdl_role_assignments)"),
 "grade_categories": ("id,courseid,parent,depth,fullname,aggregation,keephigh,droplow,aggregateonlygraded", None),
 "grade_items": ("id,courseid,categoryid,itemname,itemtype,itemmodule,iteminstance,itemnumber,grademin,grademax,gradepass,aggregationcoef,hidden,locked,sortorder", None),
 "grade_grades": ("id,itemid,userid,rawgrade,finalgrade,hidden,locked,usermodified,timecreated,timemodified", None),
 "modules": ("id,name", None),
 "assign": ("id,course,name,intro,allowsubmissionsfromdate,duedate,cutoffdate,submissiondrafts,requiresubmissionstatement,grade,attemptreopenmethod,maxattempts,completionsubmit,teamsubmission,timemodified", None),
 "course_modules": ("id,course,module,instance,completion,completiongradeitemnumber,availability,deletioninprogress", None),
 "assign_plugin_config": ("id,assignment,plugin,subtype,name,value", None),
 "assign_submission": ("id,assignment,userid,attemptnumber,status,latest,timecreated,timemodified", None),
 "assignsubmission_onlinetext": ("id,submission,onlinetext", None),
 "assign_grades": ("id,assignment,userid,attemptnumber,grade,grader,timemodified", None),
 "assign_overrides": ("id,assignid,userid,groupid,allowsubmissionsfromdate,duedate,cutoffdate", None),
 "assign_user_flags": ("id,assignment,userid,locked,extensionduedate", None),
 "course_modules_completion": ("id,coursemoduleid,userid,completionstate,timemodified", None),
 "course_completion_criteria": ("id,course,criteriatype,module,moduleinstance,courseinstance,timeend,gradepass,role", None),
 "course_completion_aggr_methd": ("id,course,criteriatype,method", None),
 "course_completions": ("id,userid,course,timecompleted", None),
 "course_completion_crit_compl": ("id,userid,criteriaid,timecompleted", None),
 "files": ("id,component,filearea,filename", None),
}
def q(sql):
    out = subprocess.run(["docker","compose","-f","infra/docker-compose.yml","exec","-T","moodle-db","psql","-U","moodle","-d","moodle","-At","-c",sql],capture_output=True,text=True,check=True).stdout
    return out
TYPES={"bigint":"BIGINT","smallint":"SMALLINT","integer":"INTEGER","numeric":"DECIMAL(10,5)","text":"TEXT","character varying":"VARCHAR(1333)","character":"CHAR(1)"}
lines=["-- Moodle 5.3.1 with the sample data of infra/sample-data, as the migration reads it: only the tables and columns",
"-- the migration and Verify use. Written by infra/migration/make-test-fixture.py from the running Moodle of infra/.",""]
for t,(cols,where) in T.items():
    cl=cols.split(",")
    meta=dict(l.split("|",1) for l in q(f"SELECT column_name||'|'||data_type FROM information_schema.columns WHERE table_name='mdl_{t}'").split("\n") if l)
    defs=[]
    for c in cl:
        ty=TYPES[meta[c]]
        defs.append(f"    {c} {ty}"+(" PRIMARY KEY" if c=="id" else ""))
    name = f'mdl_{t}' if t!="user" else 'mdl_user'
    lines.append(f"CREATE TABLE {name} (\n"+",\n".join(defs)+"\n);")
    sel="json_agg(json_build_array("+",".join(cl)+") ORDER BY "+cl[0]+")"
    data=q(f"SELECT {sel} FROM mdl_{t}"+(f" WHERE {where}" if where else ""))
    rows=json.loads(data) if data.strip() else None
    if rows:
        vals=[]
        for r in rows:
            vs=[]
            for v in r:
                if v is None: vs.append("NULL")
                elif isinstance(v,(int,float)): vs.append(repr(v))
                else: vs.append("'"+str(v).replace("'","''")+"'")
            vals.append("("+", ".join(vs)+")")
        lines.append(f"INSERT INTO {name} ({cols}) VALUES\n    "+",\n    ".join(vals)+";")
    lines.append("")
open(sys.argv[1] if len(sys.argv) > 1 else "infra/migration/src/test/resources/moodle-sample.sql", "w").write("\n".join(lines))
