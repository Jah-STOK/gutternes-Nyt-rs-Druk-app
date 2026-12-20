-- Tillad korttypen 'hvemvar' ("Hvem var det?") for egne kort.
-- Teksten gemmes som `Spørgsmål || svar1 | svar2 | svar3`; længdegrænsen (1–300 tegn, custom_cards_text_len fra 004)
-- er allerede stor nok og røres ikke.
-- Kun CHECK-constraintens typeliste udvides ('spiller' er et indbygget kort og findes ikke som eget kort).
alter table public.custom_cards drop constraint if exists custom_cards_type_check;
alter table public.custom_cards add constraint custom_cards_type_check
  check (type in ('mest','hvem','udfordring','aldrig','regel','drikhvis','hvemvar'));
