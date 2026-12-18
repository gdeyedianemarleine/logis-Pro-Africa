;(() => {
  const regions = {
    'ABIDJAN': {
      'Abidjan': {
        'communes': ['Abidjan'],
        'quartiers': {
          'Plateau': ['Plateau Cité', 'Plateau Est', 'Plateau Ouest', 'Cité Abidjanaise', 'Le Collapse', 'Souacré', 'Kouvali', 'Sobeck'],
          'Cocody': ['Cocody Rien', 'Cocody Nord', 'Cocody Sud', 'Cocody Est', 'Cocody Ouest', 'Soubré', 'Toumodi', 'Binger', 'Kossi', 'Azo'],
          'Kouamekro': ['Kouamekro', 'Toumodi', 'Doussou', 'Binger', 'Kossi', 'Azo', 'N\'Dri', 'Kouadio'],
          'Sassandra': ['Sassandra Centre', 'Sassandra Nord', 'Sassandra Sud'],
          'Yopougon': ['Yopougon Centre', 'Yopougon Nord', 'Yopougon Sud', 'Yopougon Est', 'Yopougon Ouest', 'Koumassan', 'Agranovi'],
          'Marcory': ['Marcory Centre', 'Marcory Nord', 'Marcory Sud', 'Marcory Ouest'],
          'Obora': ['Obora Centre', 'Obora Nord', 'Obora Sud'],
          'Shore': ['Shore Centre', 'Shore Nord', 'Shore Sud']
        }
      }
    },
    'MOHEDE': {
      'Bouake': {
        'communes': ['Bouake'],
        'quartiers': {
          'Bouake Centre': ['Bouake Centre Ville', 'Bouake Centre Plateau'],
          'Bouake Nord': ['Bouake Nord Ville', 'Bouake Nord Plateau'],
          'Bouake Sud': ['Bouake Sud Ville', 'Bouake Sud Plateau'],
          'Bouake Ouest': ['Bouake Ouest Ville', 'Bouake Ouest Plateau', 'Bouake Ouest Kouto'],
          'Bouake Est': ['Bouake Est Ville', 'Bouake Est Plateau'],
          'Soubre': ['Soubre Ville', 'Soubre Plateau'],
          'Toumodi': ['Toumodi Ville', 'Toumodi Centre'],
          'Kossi': ['Kossi Ville', 'Kossi Centre'],
          'Azo': ['Azo Ville', 'Azo Centre']
        }
      },
      'San-Pedro': {
        'communes': ['San-Pedro'],
        'quartiers': {
          'San-Pedro Ville': ['San-Pedro Ville Centre', 'San-Pedro Ville Plateau'],
          'San-Pedro Plateau': ['San-Pedro Plateau Centre', 'San-Pedro Plateau Nord'],
          'San-Pedro Nord': ['San-Pedro Nord Ville', 'San-Pedro Nord Plateau'],
          'San-Pedro Sud': ['San-Pedro Sud Ville', 'San-Pedro Sud Plateau'],
          'San-Pedro Ouest': ['San-Pedro Ouest Ville', 'San-Pedro Ouest Plateau']
        }
      },
      'Sassandra': {
        'communes': ['Sassandra'],
        'quartiers': {
          'Sassandra Ville': ['Sassandra Ville Centre', 'Sassandra Ville Plateau'],
          'Sassandra Centre': ['Sassandra Centre Ville', 'Sassandra Centre Plateau'],
          'Sassandra Nord': ['Sassandra Nord Ville', 'Sassandra Nord Plateau'],
          'Sassandra Sud': ['Sassandra Sud Ville', 'Sassandra Sud Plateau']
        }
      },
      'Tabou': {
        'communes': ['Tabou'],
        'quartiers': {
          'Tabou Ville': ['Tabou Ville Centre', 'Tabou Ville Plateau'],
          'Tabou Centre': ['Tabou Centre Ville', 'Tabou Centre Plateau'],
          'Tabou Nord': ['Tabou Nord Ville', 'Tabou Nord Plateau'],
          'Tabou Sud': ['Tabou Sud Ville', 'Tabou Sud Plateau']
        }
      },
      'Aboisso': {
        'communes': ['Aboisso'],
        'quartiers': {
          'Aboisso Ville': ['Aboisso Ville Centre', 'Aboisso Ville Plateau'],
          'Aboisso Centre': ['Aboisso Centre Ville', 'Aboisso Centre Plateau'],
          'Aboisso Nord': ['Aboisso Nord Ville', 'Aboisso Nord Plateau'],
          'Aboisso Sud': ['Aboisso Sud Ville', 'Aboisso Sud Plateau']
        }
      },
      'Toulous': {
        'communes': ['Toulous'],
        'quartiers': {
          'Toulous Centre': ['Toulous Centre Ville', 'Toulous Centre Plateau'],
          'Toulous Nord': ['Toulous Nord Ville', 'Toulous Nord Plateau'],
          'Toulous Sud': ['Toulous Sud Ville', 'Toulous Sud Plateau'],
          'Toulous Ouest': ['Toulous Ouest Ville', 'Toulous Ouest Plateau']
        }
      },
      'Zendan': {
        'communes': ['Zendan'],
        'quartiers': {
          'Zendan Ville': ['Zendan Ville Centre', 'Zendan Ville Plateau'],
          'Zendan Centre': ['Zendan Centre Ville', 'Zendan Centre Plateau'],
          'Zendan Nord': ['Zendan Nord Ville', 'Zendan Nord Plateau']
        }
      }
    },
    'SAHARA': {
      'Sakete': {
        'communes': ['Sakete'],
        'quartiers': {
          'Sakete Ville': ['Sakete Ville Centre', 'Sakete Ville Plateau'],
          'Sakete Centre': ['Sakete Centre Ville', 'Sakete Centre Plateau'],
          'Sakete Nord': ['Sakete Nord Ville', 'Sakete Nord Plateau'],
          'Sakete Sud': ['Sakete Sud Ville', 'Sakete Sud Plateau']
        }
      },
      'Tokobe': {
        'communes': ['Tokobe'],
        'quartiers': {
          'Tokobe Ville': ['Tokobe Ville Centre', 'Tokobe Ville Plateau'],
          'Tokobe Centre': ['Tokobe Centre Ville', 'Tokobe Centre Plateau'],
          'Tokobe Nord': ['Tokobe Nord Ville', 'Tokobe Nord Plateau']
        }
      },
      'Atakpame': {
        'communes': ['Atakpame'],
        'quartiers': {
          'Atakpame Ville': ['Atakpame Ville Centre', 'Atakpame Ville Plateau'],
          'Atakpame Centre': ['Atakpame Centre Ville', 'Atakpame Centre Plateau'],
          'Atakpame Nord': ['Atakpame Nord Ville', 'Atakpame Nord Plateau']
        }
      },
      'Aneho': {
        'communes': ['Aneho'],
        'quartiers': {
          'Aneho Ville': ['Aneho Ville Centre', 'Aneho Ville Plateau'],
          'Aneho Centre': ['Aneho Centre Ville', 'Aneho Centre Plateau'],
          'Aneho Nord': ['Aneho Nord Ville', 'Aneho Nord Plateau'],
          'Aneho Sud': ['Aneho Sud Ville', 'Aneho Sud Plateau']
        }
      },
      'Kpalime': {
        'communes': ['Kpalime'],
        'quartiers': {
          'Kpalime Ville': ['Kpalime Ville Centre', 'Kpalime Ville Plateau'],
          'Kpalime Centre': ['Kpalime Centre Ville', 'Kpalime Centre Plateau'],
          'Kpalime Nord': ['Kpalime Nord Ville', 'Kpalime Nord Plateau'],
          'Kpalime Sud': ['Kpalime Sud Ville', 'Kpalime Sud Plateau']
        }
      },
      'Xejie': {
        'communes': ['Xejie'],
        'quartiers': {
          'Xejie Ville': ['Xejie Ville Centre', 'Xejie Ville Plateau'],
          'Xejie Centre': ['Xejie Centre Ville', 'Xejie Centre Plateau'],
          'Xejie Nord': ['Xejie Nord Ville', 'Xejie Nord Plateau']
        }
      },
      'Gbadjeni': {
        'communes': ['Gbadjeni'],
        'quartiers': {
          'Gbadjeni Ville': ['Gbadjeni Ville Centre', 'Gbadjeni Ville Plateau'],
          'Gbadjeni Centre': ['Gbadjeni Centre Ville', 'Gbadjeni Centre Plateau'],
          'Gbadjeni Nord': ['Gbadjeni Nord Ville', 'Gbadjeni Nord Plateau']
        }
      }
    },
    'KOREGOGU': {
      'Bassila': {
        'communes': ['Bassila'],
        'quartiers': {
          'Bassila Ville': ['Bassila Ville Centre', 'Bassila Ville Plateau'],
          'Bassila Centre': ['Bassila Centre Ville', 'Bassila Centre Plateau'],
          'Bassila Nord': ['Bassila Nord Ville', 'Bassila Nord Plateau']
        }
      },
      'Foulasse': {
        'communes': ['Foulasse'],
        'quartiers': {
          'Foulasse Ville': ['Foulasse Ville Centre', 'Foulasse Ville Plateau'],
          'Foulasse Centre': ['Foulasse Centre Ville', 'Foulasse Centre Plateau'],
          'Foulasse Nord': ['Foulasse Nord Ville', 'Foulasse Nord Plateau']
        }
      },
      'Kassou': {
        'communes': ['Kassou'],
        'quartiers': {
          'Kassou Ville': ['Kassou Ville Centre', 'Kassou Ville Plateau'],
          'Kassou Centre': ['Kassou Centre Ville', 'Kassou Centre Plateau'],
          'Kassou Nord': ['Kassou Nord Ville', 'Kassou Nord Plateau']
        }
      },
      'Aguessa': {
        'communes': ['Aguessa'],
        'quartiers': {
          'Aguessa Ville': ['Aguessa Ville Centre', 'Aguessa Ville Plateau'],
          'Aguessa Centre': ['Aguessa Centre Ville', 'Aguessa Centre Plateau'],
          'Aguessa Nord': ['Aguessa Nord Ville', 'Aguessa Nord Plateau']
        }
      },
      'Bolaponso': {
        'communes': ['Bolaponso'],
        'quartiers': {
          'Bolaponso Ville': ['Bolaponso Ville Centre', 'Bolaponso Ville Plateau'],
          'Bolaponso Centre': ['Bolaponso Centre Ville', 'Bolaponso Centre Plateau'],
          'Bolaponso Nord': ['Bolaponso Nord Ville', 'Bolaponso Nord Plateau']
        }
      },
      'Godagne': {
        'communes': ['Godagne'],
        'quartiers': {
          'Godagne Ville': ['Godagne Ville Centre', 'Godagne Ville Plateau'],
          'Godagne Centre': ['Godagne Centre Ville', 'Godagne Centre Plateau'],
          'Godagne Nord': ['Godagne Nord Ville', 'Godagne Nord Plateau']
        }
      },
      'Zouan-Hepia': {
        'communes': ['Zouan-Hepia'],
        'quartiers': {
          'Zouan-Hepia Ville': ['Zouan-Hepia Ville Centre', 'Zouan-Hepia Ville Plateau'],
          'Zouan-Hepia Centre': ['Zouan-Hepia Centre Ville', 'Zouan-Hepia Centre Plateau'],
          'Zouan-Hepia Nord': ['Zouan-Hepia Nord Ville', 'Zouan-Hepia Nord Plateau']
        }
      }
    },
    'MARAHOE': {
      'Sassandra': {
        'communes': ['Sassandra', 'Sassandra-Cocody'],
        'quartiers': {
          'Sassandra Ville': ['Sassandra Ville Centre', 'Sassandra Ville Plateau'],
          'Sassandra Centre': ['Sassandra Centre Ville', 'Sassandra Centre Plateau'],
          'Sassandra Nord': ['Sassandra Nord Ville', 'Sassandra Nord Plateau'],
          'Sassandra Sud': ['Sassandra Sud Ville', 'Sassandra Sud Plateau'],
          'Sassandra-Cocody': ['Sassandra-Cocody Ville', 'Sassandra-Cocody Plateau']
        }
      },
      'Tabou': {
        'communes': ['Tabou'],
        'quartiers': {
          'Tabou Ville': ['Tabou Ville Centre', 'Tabou Ville Plateau'],
          'Tabou Centre': ['Tabou Centre Ville', 'Tabou Centre Plateau'],
          'Tabou Nord': ['Tabou Nord Ville', 'Tabou Nord Plateau'],
          'Tabou Sud': ['Tabou Sud Ville', 'Tabou Sud Plateau']
        }
      },
      'Aboisso': {
        'communes': ['Aboisso'],
        'quartiers': {
          'Aboisso Ville': ['Aboisso Ville Centre', 'Aboisso Ville Plateau'],
          'Aboisso Centre': ['Aboisso Centre Ville', 'Aboisso Centre Plateau'],
          'Aboisso Nord': ['Aboisso Nord Ville', 'Aboisso Nord Plateau'],
          'Aboisso Sud': ['Aboisso Sud Ville', 'Aboisso Sud Plateau']
        }
      },
      'Toulous': {
        'communes': ['Toulous'],
        'quartiers': {
          'Toulous Centre': ['Toulous Centre Ville', 'Toulous Centre Plateau'],
          'Toulous Nord': ['Toulous Nord Ville', 'Toulous Nord Plateau'],
          'Toulous Sud': ['Toulous Sud Ville', 'Toulous Sud Plateau'],
          'Toulous Ouest': ['Toulous Ouest Ville', 'Toulous Ouest Plateau']
        }
      },
      'Zendan': {
        'communes': ['Zendan'],
        'quartiers': {
          'Zendan Ville': ['Zendan Ville Centre', 'Zendan Ville Plateau'],
          'Zendan Centre': ['Zendan Centre Ville', 'Zendan Centre Plateau'],
          'Zendan Nord': ['Zendan Nord Ville', 'Zendan Nord Plateau']
        }
      },
      'Guevedou': {
        'communes': ['Guevedou'],
        'quartiers': {
          'Guevedou Ville': ['Guevedou Ville Centre', 'Guevedou Ville Plateau'],
          'Guevedou Centre': ['Guevedou Centre Ville', 'Guevedou Centre Plateau'],
          'Guevedou Nord': ['Guevedou Nord Ville', 'Guevedou Nord Plateau']
        }
      },
      'Agnibou': {
        'communes': ['Agnibou'],
        'quartiers': {
          'Agnibou Ville': ['Agnibou Ville Centre', 'Agnibou Ville Plateau'],
          'Agnibou Centre': ['Agnibou Centre Ville', 'Agnibou Centre Plateau'],
          'Agnibou Nord': ['Agnibou Nord Ville', 'Agnibou Nord Plateau']
        }
      }
    },
    'LAGOS': {
      'Felebi': {
        'communes': ['Felebi'],
        'quartiers': {
          'Felebi Ville': ['Felebi Ville Centre', 'Felebi Ville Plateau'],
          'Felebi Centre': ['Felebi Centre Ville', 'Felebi Centre Plateau'],
          'Felebi Nord': ['Felebi Nord Ville', 'Felebi Nord Plateau'],
          'Felebi Sud': ['Felebi Sud Ville', 'Felebi Sud Plateau']
        }
      },
      'Aroue': {
        'communes': ['Aroue'],
        'quartiers': {
          'Aroue Ville': ['Aroue Ville Centre', 'Aroue Ville Plateau'],
          'Aroue Centre': ['Aroue Centre Ville', 'Aroue Centre Plateau'],
          'Aroue Nord': ['Aroue Nord Ville', 'Aroue Nord Plateau']
        }
      },
      'Bouake': {
        'communes': ['Bouake'],
        'quartiers': {
          'Bouake Centre': ['Bouake Centre Ville', 'Bouake Centre Plateau'],
          'Bouake Nord': ['Bouake Nord Ville', 'Bouake Nord Plateau'],
          'Bouake Sud': ['Bouake Sud Ville', 'Bouake Sud Plateau'],
          'Bouake Ouest': ['Bouake Ouest Ville', 'Bouake Ouest Plateau']
        }
      },
      'Sakete': {
        'communes': ['Sakete'],
        'quartiers': {
          'Sakete Ville': ['Sakete Ville Centre', 'Sakete Ville Plateau'],
          'Sakete Centre': ['Sakete Centre Ville', 'Sakete Centre Plateau'],
          'Sakete Nord': ['Sakete Nord Ville', 'Sakete Nord Plateau'],
          'Sakete Sud': ['Sakete Sud Ville', 'Sakete Sud Plateau']
        }
      },
      'Tokobe': {
        'communes': ['Tokobe'],
        'quartiers': {
          'Tokobe Ville': ['Tokobe Ville Centre', 'Tokobe Ville Plateau'],
          'Tokobe Centre': ['Tokobe Centre Ville', 'Tokobe Centre Plateau'],
          'Tokobe Nord': ['Tokobe Nord Ville', 'Tokobe Nord Plateau']
        }
      }
    },
    'SAHEL': {
      'Felou': {
        'communes': ['Felou'],
        'quartiers': {
          'Felou Ville': ['Felou Ville Centre', 'Felou Ville Plateau'],
          'Felou Centre': ['Felou Centre Ville', 'Felou Centre Plateau'],
          'Felou Nord': ['Felou Nord Ville', 'Felou Nord Plateau'],
          'Felou Sud': ['Felou Sud Ville', 'Felou Sud Plateau']
        }
      },
      'Gbaïmadougou': {
        'communes': ['Gbaïmadougou'],
        'quartiers': {
          'Gbaïmadougou Ville': ['Gbaïmadougou Ville Centre', 'Gbaïmadougou Ville Plateau'],
          'Gbaïmadougou Centre': ['Gbaïmadougou Centre Ville', 'Gbaïmadougou Centre Plateau'],
          'Gbaïmadougou Nord': ['Gbaïmadougou Nord Ville', 'Gbaïmadougou Nord Plateau']
        }
      },
      'Kankoron': {
        'communes': ['Kankoron'],
        'quartiers': {
          'Kankoron Ville': ['Kankoron Ville Centre', 'Kankoron Ville Plateau'],
          'Kankoron Centre': ['Kankoron Centre Ville', 'Kankoron Centre Plateau'],
          'Kankoron Nord': ['Kankoron Nord Ville', 'Kankoron Nord Plateau']
        }
      },
      'Kounouga': {
        'communes': ['Kounouga'],
        'quartiers': {
          'Kounouga Ville': ['Kounouga Ville Centre', 'Kounouga Ville Plateau'],
          'Kounouga Centre': ['Kounouga Centre Ville', 'Kounouga Centre Plateau'],
          'Kounouga Nord': ['Kounouga Nord Ville', 'Kounouga Nord Plateau'],
          'Kounouga Sud': ['Kounouga Sud Ville', 'Kounouga Sud Plateau']
        }
      }
    },
    'ATLANTIQUE': {
      'Abengourou': {
        'communes': ['Abengourou'],
        'quartiers': {
          'Abengourou Ville': ['Abengourou Ville Centre', 'Abengourou Ville Plateau'],
          'Abengourou Centre': ['Abengourou Centre Ville', 'Abengourou Centre Plateau'],
          'Abengourou Nord': ['Abengourou Nord Ville', 'Abengourou Nord Plateau']
        }
      },
      'Avrange': {
        'communes': ['Avrange'],
        'quartiers': {
          'Avrange Ville': ['Avrange Ville Centre', 'Avrange Ville Plateau'],
          'Avrange Centre': ['Avrange Centre Ville', 'Avrange Centre Plateau'],
          'Avrange Nord': ['Avrange Nord Ville', 'Avrange Nord Plateau']
        }
      },
      'Egueleme': {
        'communes': ['Egueleme'],
        'quartiers': {
          'Egueleme Ville': ['Egueleme Ville Centre', 'Egueleme Ville Plateau'],
          'Egueleme Centre': ['Egueleme Centre Ville', 'Egueleme Centre Plateau'],
          'Egueleme Nord': ['Egueleme Nord Ville', 'Egueleme Nord Plateau']
        }
      },
      'Kian': {
        'communes': ['Kian'],
        'quartiers': {
          'Kian Ville': ['Kian Ville Centre', 'Kian Ville Plateau'],
          'Kian Centre': ['Kian Centre Ville', 'Kian Centre Plateau'],
          'Kian Nord': ['Kian Nord Ville', 'Kian Nord Plateau']
        }
      },
      'Toumodi': {
        'communes': ['Toumodi'],
        'quartiers': {
          'Toumodi Ville': ['Toumodi Ville Centre', 'Toumodi Ville Plateau'],
          'Toumodi Centre': ['Toumodi Centre Ville', 'Toumodi Centre Plateau'],
          'Toumodi Nord': ['Toumodi Nord Ville', 'Toumodi Nord Plateau']
        }
      }
    },
    'CENTRE-SUD': {
      'Bouake': {
        'communes': ['Bouake'],
        'quartiers': {
          'Bouake Centre': ['Bouake Centre Ville', 'Bouake Centre Plateau'],
          'Bouake Nord': ['Bouake Nord Ville', 'Bouake Nord Plateau'],
          'Bouake Sud': ['Bouake Sud Ville', 'Bouake Sud Plateau'],
          'Bouake Ouest': ['Bouake Ouest Ville', 'Bouake Ouest Plateau', 'Bouake Ouest Kouto'],
          'Bouake Est': ['Bouake Est Ville', 'Bouake Est Plateau']
        }
      },
      'Sakete': {
        'communes': ['Sakete'],
        'quartiers': {
          'Sakete Ville': ['Sakete Ville Centre', 'Sakete Ville Plateau'],
          'Sakete Centre': ['Sakete Centre Ville', 'Sakete Centre Plateau'],
          'Sakete Nord': ['Sakete Nord Ville', 'Sakete Nord Plateau'],
          'Sakete Sud': ['Sakete Sud Ville', 'Sakete Sud Plateau']
        }
      },
      'Tokobe': {
        'communes': ['Tokobe'],
        'quartiers': {
          'Tokobe Ville': ['Tokobe Ville Centre', 'Tokobe Ville Plateau'],
          'Tokobe Centre': ['Tokobe Centre Ville', 'Tokobe Centre Plateau'],
          'Tokobe Nord': ['Tokobe Nord Ville', 'Tokobe Nord Plateau']
        }
      },
      'Atakpame': {
        'communes': ['Atakpame'],
        'quartiers': {
          'Atakpame Ville': ['Atakpame Ville Centre', 'Atakpame Ville Plateau'],
          'Atakpame Centre': ['Atakpame Centre Ville', 'Atakpame Centre Plateau'],
          'Atakpame Nord': ['Atakpame Nord Ville', 'Atakpame Nord Plateau']
        }
      }
    },
    'NORTHERN': {
      'Bouna': {
        'communes': ['Bouna'],
        'quartiers': {
          'Bouna Ville': ['Bouna Ville Centre', 'Bouna Ville Plateau'],
          'Bouna Centre': ['Bouna Centre Ville', 'Bouna Centre Plateau'],
          'Bouna Nord': ['Bouna Nord Ville', 'Bouna Nord Plateau'],
          'Bouna Sud': ['Bouna Sud Ville', 'Bouna Sud Plateau']
        }
      },
      'Fada': {
        'communes': ['Fada'],
        'quartiers': {
          'Fada Ville': ['Fada Ville Centre', 'Fada Ville Plateau'],
          'Fada Centre': ['Fada Centre Ville', 'Fada Centre Plateau'],
          'Fada Nord': ['Fada Nord Ville', 'Fada Nord Plateau'],
          'Fada Sud': ['Fada Sud Ville', 'Fada Sud Plateau']
        }
      },
      'Mbour': {
        'communes': ['Mbour'],
        'quartiers': {
          'Mbour Ville': ['Mbour Ville Centre', 'Mbour Ville Plateau'],
          'Mbour Centre': ['Mbour Centre Ville', 'Mbour Centre Plateau'],
          'Mbour Nord': ['Mbour Nord Ville', 'Mbour Nord Plateau']
        }
      },
      'Segou': {
        'communes': ['Segou'],
        'quartiers': {
          'Segou Ville': ['Segou Ville Centre', 'Segou Ville Plateau'],
          'Segou Centre': ['Segou Centre Ville', 'Segou Centre Plateau'],
          'Segou Nord': ['Segou Nord Ville', 'Segou Nord Plateau']
        }
      }
    },
    'HIVA': {
      'Adegle': {
        'communes': ['Adegle'],
        'quartiers': {
          'Adegle Ville': ['Adegle Ville Centre', 'Adegle Ville Plateau'],
          'Adegle Centre': ['Adegle Centre Ville', 'Adegle Centre Plateau'],
          'Adegle Nord': ['Adegle Nord Ville', 'Adegle Nord Plateau'],
          'Adegle Sud': ['Adegle Sud Ville', 'Adegle Sud Plateau']
        }
      },
      'Agnibou': {
        'communes': ['Agnibou'],
        'quartiers': {
          'Agnibou Ville': ['Agnibou Ville Centre', 'Agnibou Ville Plateau'],
          'Agnibou Centre': ['Agnibou Centre Ville', 'Agnibou Centre Plateau'],
          'Agnibou Nord': ['Agnibou Nord Ville', 'Agnibou Nord Plateau']
        }
      },
      'Agreneve': {
        'communes': ['Agreneve'],
        'quartiers': {
          'Agreneve Ville': ['Agreneve Ville Centre', 'Agreneve Ville Plateau'],
          'Agreneve Centre': ['Agreneve Centre Ville', 'Agreneve Centre Plateau'],
          'Agreneve Nord': ['Agreneve Nord Ville', 'Agreneve Nord Plateau']
        }
      }
    },
    'BENIE': {
      'Abengourou': {
        'communes': ['Abengourou'],
        'quartiers': {
          'Abengourou Ville': ['Abengourou Ville Centre', 'Abengourou Ville Plateau'],
          'Abengourou Centre': ['Abengourou Centre Ville', 'Abengourou Centre Plateau'],
          'Abengourou Nord': ['Abengourou Nord Ville', 'Abengourou Nord Plateau']
        }
      },
      'Avrange': {
        'communes': ['Avrange'],
        'quartiers': {
          'Avrange Ville': ['Avrange Ville Centre', 'Avrange Ville Plateau'],
          'Avrange Centre': ['Avrange Centre Ville', 'Avrange Centre Plateau'],
          'Avrange Nord': ['Avrange Nord Ville', 'Avrange Nord Plateau']
        }
      },
      'Egueleme': {
        'communes': ['Egueleme'],
        'quartiers': {
          'Egueleme Ville': ['Egueleme Ville Centre', 'Egueleme Ville Plateau'],
          'Egueleme Centre': ['Egueleme Centre Ville', 'Egueleme Centre Plateau'],
          'Egueleme Nord': ['Egueleme Nord Ville', 'Egueleme Nord Plateau']
        }
      }
    },
    'MOUSSAN': {
      'Agnosse': {
        'communes': ['Agnosse'],
        'quartiers': {
          'Agnosse Ville': ['Agnosse Ville Centre', 'Agnosse Ville Plateau'],
          'Agnosse Centre': ['Agnosse Centre Ville', 'Agnosse Centre Plateau'],
          'Agnosse Nord': ['Agnosse Nord Ville', 'Agnosse Nord Plateau']
        }
      },
      'Bougouni': {
        'communes': ['Bougouni'],
        'quartiers': {
          'Bougouni Ville': ['Bougouni Ville Centre', 'Bougouni Ville Plateau'],
          'Bougouni Centre': ['Bougouni Centre Ville', 'Bougouni Centre Plateau'],
          'Bougouni Nord': ['Bougouni Nord Ville', 'Bougouni Nord Plateau']
        }
      },
      'Gagnoa': {
        'communes': ['Gagnoa'],
        'quartiers': {
          'Gagnoa Ville': ['Gagnoa Ville Centre', 'Gagnoa Ville Plateau'],
          'Gagnoa Centre': ['Gagnoa Centre Ville', 'Gagnoa Centre Plateau'],
          'Gagnoa Nord': ['Gagnoa Nord Ville', 'Gagnoa Nord Plateau'],
          'Gagnoa Sud': ['Gagnoa Sud Ville', 'Gagnoa Sud Plateau']
        }
      }
    },
    'GOREGE': {
      'Bassila': {
        'communes': ['Bassila'],
        'quartiers': {
          'Bassila Ville': ['Bassila Ville Centre', 'Bassila Ville Plateau'],
          'Bassila Centre': ['Bassila Centre Ville', 'Bassila Centre Plateau'],
          'Bassila Nord': ['Bassila Nord Ville', 'Bassila Nord Plateau']
        }
      },
      'Foulasse': {
        'communes': ['Foulasse'],
        'quartiers': {
          'Foulasse Ville': ['Foulasse Ville Centre', 'Foulasse Ville Plateau'],
          'Foulasse Centre': ['Foulasse Centre Ville', 'Foulasse Centre Plateau'],
          'Foulasse Nord': ['Foulasse Nord Ville', 'Foulasse Nord Plateau']
        }
      }
    },
    'WEDEKORI': {
      'Dassou': {
        'communes': ['Dassou'],
        'quartiers': {
          'Dassou Ville': ['Dassou Ville Centre', 'Dassou Ville Plateau'],
          'Dassou Centre': ['Dassou Centre Ville', 'Dassou Centre Plateau'],
          'Dassou Nord': ['Dassou Nord Ville', 'Dassou Nord Plateau'],
          'Dassou Sud': ['Dassou Sud Ville', 'Dassou Sud Plateau']
        }
      },
      'Gagnoa': {
        'communes': ['Gagnoa'],
        'quartiers': {
          'Gagnoa Ville': ['Gagnoa Ville Centre', 'Gagnoa Ville Plateau'],
          'Gagnoa Centre': ['Gagnoa Centre Ville', 'Gagnoa Centre Plateau'],
          'Gagnoa Nord': ['Gagnoa Nord Ville', 'Gagnoa Nord Plateau'],
          'Gagnoa Sud': ['Gagnoa Sud Ville', 'Gagnoa Sud Plateau']
        }
      }
    },
    'SATURE': {
      'Bougouni': {
        'communes': ['Bougouni'],
        'quartiers': {
          'Bougouni Ville': ['Bougouni Ville Centre', 'Bougouni Ville Plateau'],
          'Bougouni Centre': ['Bougouni Centre Ville', 'Bougouni Centre Plateau'],
          'Bougouni Nord': ['Bougouni Nord Ville', 'Bougouni Nord Plateau']
        }
      }
    },
    'BALEK': {
      'Sobre': {
        'communes': ['Sobre'],
        'quartiers': {
          'Sobre Ville': ['Sobre Ville Centre', 'Sobre Ville Plateau'],
          'Sobre Centre': ['Sobre Centre Ville', 'Sobre Centre Plateau'],
          'Sobre Nord': ['Sobre Nord Ville', 'Sobre Nord Plateau'],
          'Sobre Sud': ['Sobre Sud Ville', 'Sobre Sud Plateau']
        }
      },
      'Toumodi': {
        'communes': ['Toumodi'],
        'quartiers': {
          'Toumodi Ville': ['Toumodi Ville Centre', 'Toumodi Ville Plateau'],
          'Toumodi Centre': ['Toumodi Centre Ville', 'Toumodi Centre Plateau'],
          'Toumodi Nord': ['Toumodi Nord Ville', 'Toumodi Nord Plateau']
        }
      }
    },
    'ZAMI': {
      'Kouassikro': {
        'communes': ['Kouassikro'],
        'quartiers': {
          'Kouassikro Ville': ['Kouassikro Ville Centre', 'Kouassikro Ville Plateau'],
          'Kouassikro Centre': ['Kouassikro Centre Ville', 'Kouassikro Centre Plateau'],
          'Kouassikro Nord': ['Kouassikro Nord Ville', 'Kouassikro Nord Plateau']
        }
      }
    },
    'SETTIA': {
      'Toumodi': {
        'communes': ['Toumodi'],
        'quartiers': {
          'Toumodi Ville': ['Toumodi Ville Centre', 'Toumodi Ville Plateau'],
          'Toumodi Centre': ['Toumodi Centre Ville', 'Toumodi Centre Plateau'],
          'Toumodi Nord': ['Toumodi Nord Ville', 'Toumodi Nord Plateau']
        }
      },
      'Agnibou': {
        'communes': ['Agnibou'],
        'quartiers': {
          'Agnibou Ville': ['Agnibou Ville Centre', 'Agnibou Ville Plateau'],
          'Agnibou Centre': ['Agnibou Centre Ville', 'Agnibou Centre Plateau'],
          'Agnibou Nord': ['Agnibou Nord Ville', 'Agnibou Nord Plateau']
        }
      },
      'Agreneve': {
        'communes': ['Agreneve'],
        'quartiers': {
          'Agreneve Ville': ['Agreneve Ville Centre', 'Agreneve Ville Plateau'],
          'Agreneve Centre': ['Agreneve Centre Ville', 'Agreneve Centre Plateau'],
          'Agreneve Nord': ['Agreneve Nord Ville', 'Agreneve Nord Plateau']
        }
      },
      'Atakpame': {
        'communes': ['Atakpame'],
        'quartiers': {
          'Atakpame Ville': ['Atakpame Ville Centre', 'Atakpame Ville Plateau'],
          'Atakpame Centre': ['Atakpame Centre Ville', 'Atakpame Centre Plateau'],
          'Atakpame Nord': ['Atakpame Nord Ville', 'Atakpame Nord Plateau']
        }
      }
    },
    'MTT': {
      'Kankoron': {
        'communes': ['Kankoron'],
        'quartiers': {
          'Kankoron Ville': ['Kankoron Ville Centre', 'Kankoron Ville Plateau'],
          'Kankoron Centre': ['Kankoron Centre Ville', 'Kankoron Centre Plateau'],
          'Kankoron Nord': ['Kankoron Nord Ville', 'Kankoron Nord Plateau']
        }
      }
    },
    'OUAGADOUGOU': {
      'Fada': {
        'communes': ['Fada'],
        'quartiers': {
          'Fada Ville': ['Fada Ville Centre', 'Fada Ville Plateau'],
          'Fada Centre': ['Fada Centre Ville', 'Fada Centre Plateau'],
          'Fada Nord': ['Fada Nord Ville', 'Fada Nord Plateau'],
          'Fada Sud': ['Fada Sud Ville', 'Fada Sud Plateau']
        }
      }
    },
    'ABIDJAN-LOCAL': {
      'Abidjan': {
        'communes': ['Abidjan'],
        'quartiers': {
          'Plateau': ['Plateau Cité', 'Plateau Est', 'Plateau Ouest', 'Cité Abidjanaise', 'Le Collapse', 'Souacré', 'Kouvali', 'Sobeck'],
          'Cocody': ['Cocody Rien', 'Cocody Nord', 'Cocody Sud', 'Cocody Est', 'Cocody Ouest', 'Soubré', 'Toumodi', 'Binger', 'Kossi', 'Azo'],
          'Kouamekro': ['Kouamekro', 'Toumodi', 'Doussou', 'Binger', 'Kossi', 'Azo', 'N\'Dri', 'Kouadio'],
          'Sassandra': ['Sassandra Centre', 'Sassandra Nord', 'Sassandra Sud'],
          'Yopougon': ['Yopougon Centre', 'Yopougon Nord', 'Yopougon Sud', 'Yopougon Est', 'Yopougon Ouest', 'Koumassan', 'Agranovi'],
          'Marcory': ['Marcory Centre', 'Marcory Nord', 'Marcory Sud', 'Marcory Ouest'],
          'Obora': ['Obora Centre', 'Obora Nord', 'Obora Sud'],
          'Shore': ['Shore Centre', 'Shore Nord', 'Shore Sud']
        }
      }
    }
  };

  const towns = Object.entries(regions).flatMap(([region, towns]) =>
    Object.entries(towns).flatMap(([town, data]) => ({ town, region, communes: data.communes || [], quartiers: data.quartiers || {} }))
  );

  window.getCommunes = (town) => towns.find(t => t.town === town)?.communes || [];
  window.getQuartiers = (town) => towns.find(t => t.town === town)?.quartiers || {};

  window.ciGeo = { regions, towns };

  window.getGeolocation = function(callback) {
    if (!navigator.geolocation) {
      callback({ error: 'La géolocalisation n\'est pas supportée par ce navigateur' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        };
        callback({ coordinates: coords });
      },
      (error) => {
        callback({ error: error.message });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
    );
  };

})();