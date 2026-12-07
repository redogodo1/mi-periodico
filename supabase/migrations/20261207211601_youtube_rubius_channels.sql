-- The two Rubius channels, missing from the first seed (#19).
insert into public.youtube_channels (channel_id, name, avatar_url) values
  ('UCXazgXDIYyWH-yXLAkcrFxw', 'elrubiusOMG', 'https://yt3.ggpht.com/ytc/AIdro_ltPeeQY8CUT-owxQBm6QmY9U0XAdT29J9Y97EcwGlW50wT=s240-c-k-c0x00ffffff-no-rj'),
  ('UCcjIvuxmWlS5IEQ0JdPV4Ng', 'Rubius Z', 'https://yt3.ggpht.com/ytc/AIdro_n0Vd8NnC3LfY79I0ddwZ5N-Dw6NYyk7cQxL3t989gGdQ4=s240-c-k-c0x00ffffff-no-rj')
on conflict (channel_id) do nothing;
