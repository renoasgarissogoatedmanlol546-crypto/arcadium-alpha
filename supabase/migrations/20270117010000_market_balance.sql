-- The balance boxes in the ARC Market are page code only; this is their line on the Updates page.
select public.ship_update('2026-12-market-balance', $u${"title": "Your balance in the ARC Market", "summary": "The ARC Market now shows your ARC Credits and Gems side by side.", "kind": "small", "cats": ["improvements"],
  "body": [{"cat": "improvements", "title": "Improved", "items": [{"t": "ARC and Gems together", "d": "The ARC Market and the Gem Exchange show both balances in the same boxes as the player card."}]}]}$u$, true);
