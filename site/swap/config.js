/* Everything to Doge (/swap/): the one setting for this page.

   linkId: your ChangeNOW partner "link id" (from your free partner account at https://changenow.io/affiliate).
   - Leave it as '' and the swap still works: the widget loads and swaps run without a partner account.
   - Put your id between the quotes (for example linkId: 'a1b2c3d4e5f6') to have swaps started here counted
     for your partner account. The page then also shows one line telling visitors that DogeJS may earn
     a small commission from ChangeNOW.
   Only letters, digits, - and _ are accepted (up to 64). Anything else is ignored, and the page acts as if it were empty.
   This id is not a secret: it is public in the page anyway. Never put an API key here. */
window.DOGEJS_SWAP_CONFIG = {
  linkId: ''
};
