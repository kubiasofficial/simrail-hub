; Custom welcome page only. Keep original install, uninstall, update logic.
!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME
!macroend
