-- =====================================================================
-- Barber Hudai: geen boekingsmail sturen wanneer de zaak zelf tijd blokkeert
-- ("Tijd blokkeren" in het beheerpaneel). Mag opnieuw uitgevoerd worden.
-- =====================================================================
drop trigger if exists mail_na_boeking on afspraken;
create trigger mail_na_boeking after insert on afspraken
  for each row when (not (new.dienst_id is null and new.dienst_naam = 'Geblokkeerd'))
  execute function mail_bij_boeking();
