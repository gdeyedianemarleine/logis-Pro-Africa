// Connexion de démonstration sans domaine imposé · couvre aussi les agences à l’ancienne formule mixte.
module.exports=async page=>{
  await page.waitForSelector('#login-login')
  await page.fill('#login-login','agence')
  await page.fill('#login-password','EssaiAgence!2026')
  await page.click('.loginSubmit')
}
