-- REQ-ADV-12: the site administrator assigns, changes and removes advisors. Until now the relation came only from the
-- V9 sample data. Who assigned an advisor and when is kept for the administrator's screen; rows of the sample data
-- have neither.
ALTER TABLE adv_advisor ADD COLUMN assigned_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE adv_advisor ADD COLUMN assigned_by BIGINT;

CREATE INDEX adv_advisor_advisor_ix ON adv_advisor (advisor_id);
