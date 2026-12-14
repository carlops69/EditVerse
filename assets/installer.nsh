!macro customInstall
  !insertmacro MUI_HEADER_TEXT "Bienvenido al instalador de EditVerse" "Instalará EditVerse en su computadora"
!macroend

!macro customUninstall
  !insertmacro MUI_HEADER_TEXT "Desinstalar EditVerse" "Eliminará EditVerse de su computadora"
!macroend

Function .onInstSuccess
  ; Crear entrada en el registro para desinstalación
  WriteRegStr HKCU "Software\EditVerse" "InstallPath" "$INSTDIR"
  WriteRegStr HKCU "Software\EditVerse" "Version" "${VERSION}"
  ; Sin pregunta extra al finalizar: si la app se abre o no lo decide solo la
  ; casilla «Ejecutar EditVerse» de la página final del instalador.
FunctionEnd
