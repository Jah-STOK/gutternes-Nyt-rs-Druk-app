-- Tillad den nye korttype 'hvem' ("Hvem i dette rum…?") for egne kort.
alter table public.custom_cards drop constraint if exists custom_cards_type_check;
alter table public.custom_cards add constraint custom_cards_type_check
  check (type in ('mest','hvem','udfordring','aldrig','regel'));
