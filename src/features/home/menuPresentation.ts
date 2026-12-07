const menuWords = new Set(
  'iscas mostarda vagem azeitona azeitonas cubos escuro clara claras escura escuros escuro creme cremoso cremosa agridoce agridoce vinagrete ervas filé file lombo linguiça linguica empanado empanada parmesão parmesao berinjela grão-de-bico champignon recheado recheada recheados recheadas rústica rustica rústico rustico espaguete penne parafuso verde verdes milho ervilhas fritas frito frita fatiado fatiada pernil picadinho manjericão manjericao espinafre almondegas almôndegas panqueca panquecas bolonhesa alho dourado dourada mandioquinha mandioca chuchu carne bife strogonoff arroz feijão feijao salada frango carne bovina suína suina peixe assado assada assados assadas grelhado grelhada cozido cozida refogado refogada legumes batata batatas purê pure macarrão macarrao molho tomate cebola cenoura beterraba abobrinha abóbora abobora couve alface brócolis brocolis grão grão-de-bico bico lentilha soja ervilha tofu proteína proteina texturizada vegetal farofa integral branco branca preto preta carioca doce doces fruta frutas sobremesa banana laranja maçã maca melancia mamão mamao suco água agua pão pao ovo ovos omelete tradicional vegano vegana vegetariano vegetariana com sem de da do dos das e ao à a em no na temperado temperada picado picada salteado salteada estrogonofe strogonoff'.split(
    ' ',
  ),
)

export function menuDescription(value: string) {
  if (value !== value.toLocaleUpperCase('pt-BR')) return value
  const formatted = value.replace(/[\p{L}-]+/gu, (word) => {
    const lower = word.toLocaleLowerCase('pt-BR')
    return menuWords.has(lower) ? lower : word
  })
  return formatted.replace(/^\p{L}/u, (letter) =>
    letter.toLocaleUpperCase('pt-BR'),
  )
}
