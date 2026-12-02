/* Everything to Doge (/swap/): the two settings for this page. Both can stay empty: the page works either way.

   apiKey: your ChangeNOW partner API key.
   - Where: sign in to your ChangeNOW partner account (https://changenow.io/affiliate), open the Partner Dashboard,
     then Profile settings. ChangeNOW's API documentation says the key is found there.
   - Set (as now): the page makes the swap itself, shows its own deposit screen and follows the swap live.
   - Empty (''), or if ChangeNOW refuses the key, rate-limits it or cannot be reached: the page does the first steps
     itself, then opens ChangeNOW's own form (the widget) for the last step, filled in with the visitor's choices.
   - IMPORTANT: anyone who opens this page can read this key (it is in the page's files). ChangeNOW's documentation
     says that when a key is used in a web page you should ask for a separate PRIVATE key (email partners@changenow.io).
     After that, the key here can still make swaps and read their status, but it can no longer list the transactions
     made with it, so other people cannot see your visitors' swaps. Ask for this BEFORE you put the key here.
     Someone who copies the key can make swaps with it (they count as yours) and use up its request limit
     (30 a second, 1800 a minute). If a key leaks or is misused, ask ChangeNOW (partners@changenow.io) for a new one
     and put the new one here.
   - Never put the private key here.
   - After adding it, do one small real swap yourself (a little more than the minimum) and watch it finish.

   linkId: your ChangeNOW partner "link id", used when the page shows ChangeNOW's own form and in the changenow.io links.
   - Where: in the Partner Dashboard, the widget code it gives you contains link_id=...: the part after the = is it.
   - Empty: the widget still works, swaps are just not counted for your account.
   - Set: the page also shows one line telling visitors that DogeJS may earn a small commission from ChangeNOW.

   Only letters, digits, - and _ are accepted. Anything else is ignored, and the page acts as if it were empty. */
window.DOGEJS_SWAP_CONFIG = {
  linkId: '',
  apiKey: ''
};
