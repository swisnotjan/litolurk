import type {TileKind} from '../sim'

export const kinds:Record<TileKind,string>={
  empty:'',obstacle:'ridge',spirit:'spirit',food:'food',wood:'wood',ore:'ore',idol:'idol',village:'village',
  magic:'magic',fertility:'fertility',ruins:'ruins',burial:'eye',altar:'altar',rift:'rift',lightning:'lightning',cache:'cache'
}

// The source art collection also contains alternatives for future maps. Only ship the active cast.
export const objects=[
  'explorer','farm','sawmill','academy','mine','camp','campfire','flag','released','fern','grass','flowers',
  'boulders','palm-arch','palm-straight','bush','bush-round','islet','lily','boat','sailboat','canoe','crate',
  'rock-moss','rock-small','rock','coast-falls','coast-ruins',
  ...Object.values(kinds).filter(k=>k&&!['spirit','idol'].includes(k)),...[0,1,2,3].flatMap(i=>['idol-'+i,'spirit-'+i])
]

