-- Bootstrap du premier super-administrateur (à exécuter une seule fois).
update public.profiles set role = 'superadmin' where username = 'dieumerci47';
