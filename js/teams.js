// The clubs CSKA Sofia meets this season: Bulgarian name, initials for the badge, crest (assets/crests/, sources in SOURCES.md) and shirts.
// The crests in clubs/ belong to the clubs and are not free. Without its file, or without "crest", a club gets the badge with its initials.
// Colours and patterns: the 2026-27 kits in the clubs' articles on Wikipedia (CC BY-SA 4.0), simplified. No sponsors or makers.
// A kit: [shirt, second colour, pattern, bands, sleeves (null: as the shirt), shorts, socks]; first home, then away, then third.
// Patterns: 0 plain, 1 stripes, 2 hoops, 3 diagonal halves, 4 chevron, 5 pinstripes, 6 yoke, 7 one stripe down the side,
// 8 stripes in the lower half, 9 band across the chest.
window.TEAMS={
  "CSKA Sofia": {"bg":"ЦСКА","ini":"ЦСКА","kits":[["D2101E",null,0,0,null,"D2101E","D2101E"],["F6F6F6",null,0,0,null,"F6F6F6","F6F6F6"],["141414",null,0,0,null,"141414","141414"]]},
  "Derry City": {"bg":"Дери Сити","ini":"ДС","crest":"clubs/derry-city.webp","kits":[["E01020","FFFFFF",1,9,null,"111111","FFFFFF"],["171A49",null,0,0,null,"171A49","171A49"]]},
  "Slavia Sofia": {"bg":"Славия","ini":"СЛ","crest":"clubs/slavia-sofia.webp","kits":[["F8F8F8",null,0,0,null,"F8F8F8","F8F8F8"],["B32424",null,0,0,null,"111111","111111"]]},
  "Qarabag": {"bg":"Карабах","ini":"К","crest":"clubs/qarabag.webp","kits":[["1C1C1C",null,0,0,null,"111111","111111"],["F4F4F4",null,0,0,null,"F4F4F4","F4F4F4"],["1010E8",null,0,0,null,"F4F4F4","1010E8"]]},
  "Botev Plovdiv": {"bg":"Ботев Пловдив","ini":"Б","crest":"clubs/botev-plovdiv.webp","kits":[["FFE600","111111",1,9,null,"111111","111111"],["87CEFA",null,0,0,null,"87CEFA","87CEFA"],["111111",null,0,0,"FFE600","111111","111111"]]},
  "Dunav Ruse": {"bg":"Дунав","ini":"Д","crest":"clubs/dunav-ruse.webp","kits":[["FFFFFF","2A24B4",1,7,"2A24B4","FFFFFF","FFFFFF"],["F8F8F8",null,0,0,null,"F8F8F8","F8F8F8"],["FF12A0",null,0,0,"8A1030","181146","181146"]]},
  "Maccabi Tel Aviv": {"bg":"Макаби Тел Авив","ini":"МТА","crest":"clubs/maccabi-tel-aviv.webp","kits":[["FFDF00","1F4E9E",1,5,null,"FFDF00","FFDF00"],["001450","1070C8",8,9,null,"001450","001450"]]},
  "Septemvri Sofia": {"bg":"Септември","ini":"С","crest":"clubs/septemvri-sofia.webp","kits":[["9B111E",null,0,0,null,"FFFFFF","9B111E"],["F8F8F8",null,0,0,null,"0000E0","F8F8F8"]]},
  "Botev Vratsa": {"bg":"Ботев Враца","ini":"БВ","crest":"clubs/botev-vratsa.webp","kits":[["007722",null,0,0,null,"007722","007722"],["F01818",null,0,0,null,"F01818","F01818"],["F4F4F4","BEBEBE",7,0,null,"F4F4F4","F4F4F4"]]},
  "OFI Crete": {"bg":"ОФИ Крит","ini":"ОФИ","crest":"clubs/ofi-crete.webp","kits":[["111111","FFFFFF",4,0,null,"111111","111111"],["F8F8F8",null,0,0,null,"F8F8F8","F8F8F8"],["FF6A00",null,0,0,"111111","111111","111111"]]},
  "Cherno More Varna": {"bg":"Черно море","ini":"ЧМ","crest":"clubs/cherno-more-varna.webp","kits":[["FFFFFF","0A7D22",2,7,null,"111111","007711"],["FFFFFF","9FCFFF",1,9,null,"FFFFFF","9FCFFF"],["111111","FFFFFF",9,0,null,"4F2B83","111111"]]},
  "Spartak Varna": {"bg":"Спартак Варна","ini":"СВ","crest":"clubs/spartak-varna.webp","kits":[["1010F0",null,0,0,null,"FFFFFF","1010F0"],["F8F8F8",null,0,0,null,"1010F0","F8F8F8"],["111111","D9A032",4,0,null,"111111","111111"]]},
  "Levski Sofia": {"bg":"Левски","ini":"Л","crest":"clubs/levski-sofia.webp","kits":[["0A0AD8",null,0,0,null,"0A0AD8","0A0AD8"],["EFD478","8E7A34",5,13,null,"EFD478","EFD478"]]},
  "Arda Kardzhali": {"bg":"Арда","ini":"А","crest":"clubs/arda-kardzhali.webp","kits":[["A9DCF0",null,0,0,null,"FFFFFF","B0E0FF"],["141A66",null,0,0,null,"000060","000060"],["F8F8F8",null,0,0,null,"F8F8F8","F8F8F8"]]},
  "Lokomotiv Sofia": {"bg":"Локомотив София","ini":"ЛС","crest":"clubs/lokomotiv-sofia.webp","kits":[["F01010","111111",1,9,null,"111111","F01010"],["F8F8F8","111111",9,0,null,"F8F8F8","F8F8F8"],["00DACA","0A1C48",4,0,null,"00DACA","00DACA"]]},
  "Lokomotiv Plovdiv": {"bg":"Локомотив Пловдив","ini":"ЛП","crest":"lokomotiv-plovdiv.webp","kits":[["111111","FFFFFF",5,9,null,"111111","111111"],["F8F8F8","111111",7,0,null,"F8F8F8","F8F8F8"],["80BFFF","FFFFFF",5,9,null,"80BFFF","80BFFF"]]},
  "CSKA 1948": {"bg":"ЦСКА 1948","ini":"1948","crest":"clubs/cska-1948.webp","kits":[["F01010",null,0,0,null,"FFFFFF","F01010"],["F8F8F8",null,0,0,null,"F01010","F8F8F8"],["111111",null,0,0,null,"111111","111111"]]},
  "Monaco": {"bg":"Монако","ini":"М","crest":"clubs/monaco.webp","kits":[["F01414","FFFFFF",3,0,"FFFFFF","F01414","F01414"],["542D34",null,0,0,null,"542D34","542D34"],["C2EFE5",null,0,0,null,"C2EFE5","C2EFE5"]]},
  "Nessebar": {"bg":"Несебър","ini":"Н","crest":"clubs/nessebar.webp","kits":[["0A5BB5",null,0,0,null,"436EEE","436EEE"],["F8F8F8","0A5BB5",6,0,null,"F8F8F8","F8F8F8"],["FFFF00","0A5BB5",6,0,null,"436EEE","FFFF00"]]},
  "Nordsjaelland": {"bg":"Норшелан","ini":"НШ","crest":"clubs/nordsjaelland.webp","kits":[["F01414",null,0,0,null,"F01414","F01414"],["000055",null,0,0,null,"000055","000055"],["F8F8F8",null,0,0,null,"111111","111111"]]},
  "Ludogorets Razgrad": {"bg":"Лудогорец","ini":"Л","crest":"clubs/ludogorets-razgrad.webp","kits":[["008A00","FFFFFF",8,9,null,"008000","008000"],["FFF542",null,0,0,null,"FFF542","FFF542"],["110066","F08030",8,13,null,"110066","110066"]]},
  "Panathinaikos": {"bg":"Панатинайкос","ini":"ПАО","crest":"clubs/panathinaikos.webp","kits":[["0F4F2C",null,0,0,null,"1B6A64","1B6A64"],["F8F8F8","0F3F2C",9,0,null,"F8F8F8","F8F8F8"],["111111",null,0,0,null,"111111","111111"]]},
  "Trabzonspor": {"bg":"Трабзонспор","ini":"ТС","crest":"clubs/trabzonspor.webp","kits":[["5A1129","74B7E6",1,5,null,"5A1129","5A1129"],["74B7E6",null,0,0,null,"74B7E6","74B7E6"],["111111",null,0,0,null,"111111","111111"]]},
  "KuPS": {"bg":"КуПС","ini":"КПС","crest":"clubs/kups.webp","kits":[["FFDD00",null,0,0,null,"111111","FFDD00"],["F8F8F8",null,0,0,null,"F8F8F8","F8F8F8"],["161616",null,0,0,null,"111111","111111"]]},
  "FC Thun": {"bg":"Тун","ini":"ТУН","crest":"thun.webp","kits":[["F01010",null,0,0,null,"F01010","F01010"],["F8F8F8",null,0,0,null,"F8F8F8","F8F8F8"]]},
  "Red Star Belgrade": {"bg":"Цървена звезда","ini":"ЦЗ","crest":"clubs/red-star-belgrade.webp","kits":[["F01010","FFFFFF",1,7,null,"F01010","F01010"],["000055","F01010",5,9,null,"000055","000055"],["F8F8F8","F01010",5,7,null,"F8F8F8","F8F8F8"]]},
  "Gent": {"bg":"Гент","ini":"ГЕ","crest":"clubs/gent.webp","kits":[["0023DD",null,0,0,null,"0023DD","0023DD"],["F8F8F8",null,0,0,null,"F8F8F8","F8F8F8"],["F0FF0F",null,0,0,null,"F0FF0F","F0FF0F"]]}
};
