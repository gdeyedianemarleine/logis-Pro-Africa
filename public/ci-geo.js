;(() => {
  const regions = {
    'ABIDJAN': {
      'Abidjan': {
        'communes': ['Abobo', 'Adjamé', 'Anyama', 'Attécoubé', 'Bingerville', 'Cocody', 'Koumassi', 'Marcory', 'Plateau', 'Port-Bouët', 'Treichville', 'Yopougon'],
        'quartiers': {
          'Abobo': {
            'noms': ['Abobo Centre', 'Abobo Avocatier', 'Abobo Baoulé', 'Abobo Doumé', 'Abobo Sogefiha', 'Abobo Gare', 'Abobo Camp Commando', 'Abobo Belleville', 'Abobo PK18', 'Abobo PK24', 'Abobo Samaké', 'Abobo N\'Dotré', 'Abobo Williamsville', 'Abobo Zoaté', 'Abobo Konden'],
            'sousQuartiers': {
              'Abobo Centre': ['Abobo Gare', 'Abobo Marché'],
              'Abobo Avocatier': ['Avocatier Nord', 'Avocatier Sud'],
              'Abobo Baoulé': ['Baoulé 1', 'Baoulé 2'],
              'Abobo PK18': ['PK18 Est', 'PK18 Ouest'],
              'Abobo PK24': ['PK24 Nord', 'PK24 Sud']
            }
          },
          'Adjamé': {
            'noms': ['Adjamé Centre', 'Adjamé Village', 'Adjamé 220 Logements', 'Adjamé Plateau Dokui', 'Adjamé Liberté', 'Adjamé Bracodi', 'Adjamé Abattoir', 'Adjamé Forum', 'Adjamé Cité Administrative'],
            'sousQuartiers': {
              'Adjamé Centre': ['Adjamé Hôpital', 'Adjamé Cathédrale'],
              'Adjamé Village': ['Village 1', 'Village 2'],
              'Adjamé 220 Logements': ['Bloc A', 'Bloc B', 'Bloc C'],
              'Adjamé Plateau Dokui': ['Plateau Haut', 'Plateau Bas'],
              'Adjamé Liberté': ['Liberté 1', 'Liberté 2']
            }
          },
          'Anyama': {
            'noms': ['Anyama Centre', 'Anyama N\'Gatty', 'Anyama Koffikro', 'Anyama Akakro', 'Anyama M\'Batto', 'Anyama Afféry', 'Anyama Bingerville'],
            'sousQuartiers': {
              'Anyama Centre': ['Anyama Marché', 'Anyama Hôpital'],
              'Anyama N\'Gatty': ['N\'Gatty 1', 'N\'Gatty 2'],
              'Anyama Koffikro': ['Koffikro Est', 'Koffikro Ouest']
            }
          },
          'Attécoubé': {
            'noms': ['Attécoubé Centre', 'Attécoubé Banco', 'Attécoubé Williamsville', 'Attécoubé Anoumabo', 'Attécoubé Sobara', 'Attécoubé Ahoua', 'Attécoubé Wassa', 'Attécoubé Abidjan Nord'],
            'sousQuartiers': {
              'Attécoubé Centre': ['Attécoubé Hôpital', 'Attécoubé Cathédrale'],
              'Attécoubé Banco': ['Banco 1', 'Banco 2'],
              'Attécoubé Williamsville': ['Williamsville Nord', 'Williamsville Sud']
            }
          },
          'Bingerville': {
            'noms': ['Bingerville Centre', 'Bingerville Hôpital', 'Bingerville Université', 'Bingerville Ébrié', 'Bingerville Assouindé', 'Bingerville Treichville'],
            'sousQuartiers': {
              'Bingerville Centre': ['Bingerville Marché', 'Bingerville Police'],
              'Bingerville Hôpital': ['Hôpital Régional'],
              'Bingerville Université': ['Campus Principal', 'Campus Est']
            }
          },
          'Cocody': {
            'noms': ['Cocody Centre', 'Cocody Riviera', 'Cocody Deux Plateaux', 'Cocody Angré', 'Cocody Les Mille Maquis', 'Cocody Cité des Arts', 'Cocody Ambassades', 'Cocody Palmeraie', 'Cocody Valéry Giscard d\'Estaing', 'Cocody Geniève', 'Cocody Latrille', 'Cocody Saint-Jean', 'Cocody Mermoz', 'Cocody Attoban', 'Cocody Danga', 'Cocody Blockhauss'],
            'sousQuartiers': {
              'Cocody Centre': ['Cocody Marché', 'Cocody Hôpital'],
              'Cocody Riviera': ['Riviera Nord', 'Riviera Sud'],
              'Cocody Deux Plateaux': ['Plateau 1', 'Plateau 2'],
              'Cocody Angré': ['Angré Centre', 'Angré Est', 'Angré Ouest']
            }
          },
          'Koumassi': {
            'noms': ['Koumassi Centre', 'Koumassi Camp Militaire', 'Koumassi Sicogi', 'Koumassi Progrès', 'Koumassi N\'Gattakro', 'Koumassi Sodeci', 'Koumassi Biafra', 'Koumassi Château', 'Koumassi Niangon', 'Koumassi Siporex'],
            'sousQuartiers': {
              'Koumassi Centre': ['Koumassi Marché', 'Koumassi Hôpital'],
              'Koumassi Camp Militaire': ['Bâtiment A', 'Bâtiment B'],
              'Koumassi Progrès': ['Progrès 1', 'Progrès 2']
            }
          },
          'Marcory': {
            'noms': ['Marcory Centre', 'Marcory Zone 4', 'Marcory Zone 3', 'Marcory Zone 2', 'Marcory Zone 1', 'Marcory Résidentiel', 'Marcory Anoumabo', 'Marcory Siporex', 'Marcory Biafra'],
            'sousQuartiers': {
              'Marcory Centre': ['Marcory Hôpital', 'Marcory Cathédrale'],
              'Marcory Zone 4': ['Zone 4A', 'Zone 4B'],
              'Marcory Zone 3': ['Zone 3A', 'Zone 3B'],
              'Marcory Zone 2': ['Zone 2A', 'Zone 2B'],
              'Marcory Zone 1': ['Zone 1A', 'Zone 1B']
            }
          },
          'Plateau': {
            'noms': ['Plateau Centre', 'Plateau Cité Administrative', 'Plateau Quartier des Affaires', 'Plateau Cathédrale', 'Plateau Hôtel de Ville', 'Plateau Banque Centrale', 'Plateau Immeuble Sci', 'Plateau Immeuble Caisse'],
            'sousQuartiers': {
              'Plateau Centre': ['Place du Marché', 'Hôtel de Ville'],
              'Plateau Cité Administrative': ['Bâtiment A', 'Bâtiment B'],
              'Plateau Quartier des Affaires': ['Immeuble 1', 'Immeuble 2'],
              'Plateau Cathédrale': ['Cathédrale Extérieur', 'Cathédrale Intérieur']
            }
          },
          'Port-Bouët': {
            'noms': ['Port-Bouët Centre', 'Port-Bouët Aéroport', 'Port-Bouët Vridi', 'Port-Bouët Treichville', 'Port-Bouët Cité CIE', 'Port-Bouët Quartier France', 'Port-Bouët Quartier Libanais', 'Port-Bouët Quartier Peulh'],
            'sousQuartiers': {
              'Port-Bouët Centre': ['Port-Bouët Marché', 'Port-Bouët Hôpital'],
              'Port-Bouët Aéroport': ['Aéroport Terminal 1', 'Aéroport Terminal 2'],
              'Port-Bouët Vridi': ['Vridi Hôtel', 'Vridi Résidentiel']
            }
          },
          'Treichville': {
            'noms': ['Treichville Centre', 'Treichville Zone 1', 'Treichville Zone 2', 'Treichville Zone 3', 'Treichville Zone 4', 'Treichville Marché', 'Treichville Port', 'Treichville Église', 'Treichville Lycée', 'Treichville Hôpital'],
            'sousQuartiers': {
              'Treichville Centre': ['Treichville Hôpital', 'Treichville Cathédrale'],
              'Treichville Zone 1': ['Zone 1A', 'Zone 1B'],
              'Treichville Zone 2': ['Zone 2A', 'Zone 2B'],
              'Treichville Marché': ['Marché Principal', 'Marché Artisanat']
            }
          },
          'Yopougon': {
            'noms': ['Yopougon Centre', 'Yopougon Niangon', 'Yopougon Kouté', 'Yopougon Siporex', 'Yopougon Toit Rouge', 'Yopougon Gesco', 'Yopougon Wassakara', 'Yopougon Selmer', 'Yopougon Andokoi', 'Yopougon Banco', 'Yopougon Maroc', 'Yopougon Sideci', 'Yopougon Ananeraie', 'Yopougon Académie', 'Yopougon Michel', 'Yopougon Sicogi', 'Yopougon Village', 'Yopougon Wêrê', 'Yopougon Km 17', 'Yopougon Km 22', 'Yopougon Km 27'],
            'sousQuartiers': {
              'Yopougon Centre': ['Yopougon Hôpital', 'Yopougon Police'],
              'Yopougon Niangon': ['Niangon 1', 'Niangon 2'],
              'Yopougon Kouté': ['Kouté Nord', 'Kouté Sud'],
              'Yopougon Siporex': ['Siporex Centre', 'Siporex Résidentiel'],
              'Yopougon Toit Rouge': ['Toit Rouge 1', 'Toit Rouge 2'],
              'Yopougon Km 17': ['Kilomètre 17', 'Relief'],
              'Yopougon Km 22': ['Kilomètre 22'],
              'Yopougon Km 27': ['Kilomètre 27']
            }
          }
        }
      }
    },
    'BAS-SASSANDRA': {
      'San-Pédro': {
        'communes': ['San-Pédro', 'Doba', 'Gbogolo', 'Grand-Béréby', 'Kakou-Léman', 'Tabou'],
        'quartiers': {
          'San-Pédro': {
            'noms': ['San-Pédro Centre', 'San-Pédro Port', 'San-Pédro Industriel', 'San-Pédro Résidentiel', 'San-Pédro Biafra', 'San-Pédro Douane', 'San-Pédro Marché', 'San-Pédro Hôpital', 'San-Pédro Lycée', 'San-Pédro Cathédrale'],
            'sousQuartiers': {
              'San-Pédro Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'San-Pédro Port': ['Port Principal', 'Quai 1', 'Quai 2'],
              'San-Pédro Industriel': ['Zone Industrielle 1', 'Zone Industrielle 2'],
              'San-Pédro Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'San-Pédro Marché': ['Marché Principal', 'Marché Artisanat'],
              'San-Pédro Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'San-Pédro Lycée': ['Lycée Technique', 'Lycée Général']
            }
          },
          'Tabou': {
            'noms': ['Tabou Centre', 'Tabou Port', 'Tabou Village', 'Tabou Plage', 'Tabou Hôpital', 'Tabou Marché'],
            'sousQuartiers': {
              'Tabou Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Tabou Port': ['Port Principal', 'Quai'],
              'Tabou Village': ['Village 1', 'Village 2', 'Résidentiel'],
              'Tabou Plage': ['Plage Principale', 'Plage du Soleil'],
              'Tabou Hôpital': ['Hôpital Régional'],
              'Tabou Marché': ['Marché Principal']
            }
          },
          'Grand-Béréby': {
            'noms': ['Grand-Béréby Centre', 'Grand-Béréby Plage', 'Grand-Béréby Village', 'Grand-Béréby Hôpital'],
            'sousQuartiers': {
              'Grand-Béréby Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Grand-Béréby Plage': ['Plage Principale', 'Plage du Nord'],
              'Grand-Béréby Village': ['Village 1', 'Village 2'],
              'Grand-Béréby Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          }
        }
      },
      'Sassandra': {
        'communes': ['Sassandra', 'Davé', 'Gboklè', 'Guépahouo', 'Kéhiri', 'Lobo', 'Zérégouin'],
        'quartiers': {
          'Sassandra': {
            'noms': ['Sassandra Centre', 'Sassandra Port', 'Sassandra Phare', 'Sassandra Village', 'Sassandra Hôpital', 'Sassandra Marché', 'Sassandra Lycée'],
            'sousQuartiers': {
              'Sassandra Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Sassandra Port': ['Port Principal', 'Quai 1', 'Quai 2'],
              'Sassandra Phare': ['Phare 1', 'Phare 2'],
              'Sassandra Village': ['Village 1', 'Village 2'],
              'Sassandra Hôpital': ['Hôpital Régional'],
              'Sassandra Marché': ['Marché Principal', 'Marché Artisanat'],
              'Sassandra Lycée': ['Lycée Technique']
            }
          }
        }
      }
    },
    'COMOÉ': {
      'Abengourou': {
        'communes': ['Abengourou', 'Agnibilékrou', 'Amoriakro', 'Anouman-Broukro', 'Bétié', 'Béoumi', 'Bocanda', 'Bongouanou', 'Danguira', 'Daoukro', 'Diabo', 'Dimbokro', 'Ettien-Kouakou', 'Kouassi-Kouassikro', 'Lolo', 'M\'Bahiakro', 'M\'Batto', 'N\'Gattakro', 'Niamouéni', 'N\'Zikro', 'Prikro', 'Tanglan', 'Toumodi'],
        'quartiers': {
          'Abengourou': {
            'noms': ['Abengourou Centre', 'Abengourou Marché', 'Abengourou Hôpital', 'Abengourou Lycée', 'Abengourou Cathédrale', 'Abengourou Résidentiel', 'Abengourou Zaranou', 'Abengourou N\'Gattakro', 'Abengourou Anziman', 'Abengourou Aguessy'],
            'sousQuartiers': {
              'Abengourou Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Abengourou Marché': ['Marché Principal', 'Marché Artisanat'],
              'Abengourou Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Abengourou Lycée': ['Lycée Technique', 'Lycée Général'],
              'Abengourou Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Abengourou Zaranou': ['Zaranou 1', 'Zaranou 2'],
              'Abengourou N\'Gattakro': ['N\'Gattakro 1', 'N\'Gattakro 2'],
              'Abengourou Anziman': ['Anziman Centre', 'Anziman Résidentiel'],
              'Abengourou Aguessy': ['Aguessy 1', 'Aguessy 2']
            }
          },
          'Bongouanou': {
            'noms': ['Bongouanou Centre', 'Bongouanou Marché', 'Bongouanou Hôpital', 'Bongouanou Lycée', 'Bongouanou Cathédrale'],
            'sousQuartiers': {
              'Bongouanou Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Bongouanou Marché': ['Marché Principal', 'Marché Artisanat'],
              'Bongouanou Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Bongouanou Lycée': ['Lycée Technique'],
              'Bongouanou Cathédrale': ['Cathédrale Extérieure', 'Cathédrale Intérieure']
            }
          },
          'Daoukro': {
            'noms': ['Daoukro Centre', 'Daoukro Marché', 'Daoukro Hôpital', 'Daoukro Lycée'],
            'sousQuartiers': {
              'Daoukro Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Daokkro Marché': ['Marché Principal', 'Marché Artisanat'],
              'Daoukro Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Daoukro Lycée': ['Lycée Technique']
            }
          },
          'Dimbokro': {
            'noms': ['Dimbokro Centre', 'Dimbokro Marché', 'Dimbokro Hôpital', 'Dimbokro Lycée', 'Dimbokro Cathédrale'],
            'sousQuartiers': {
              'Dimbokro Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Dimbokro Marché': ['Marché Principal', 'Marché Artisanat'],
              'Dimbokro Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Dimbokro Lycée': ['Lycée Technique'],
              'Dimbokro Cathédrale': ['Cathédrale Extérieure', 'Cathédrale Intérieure']
            }
          },
          'Toumodi': {
            'noms': ['Toumodi Centre', 'Toumodi Marché', 'Toumodi Hôpital', 'Toumodi Lycée'],
            'sousQuartiers': {
              'Toumodi Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Toumodi Marché': ['Marché Principal', 'Marché Artisanat'],
              'Toumodi Hôpital': ['Centre de Santé', 'Police'],
              'Toumodi Lycée': ['Lycée Technique']
            }
          }
        }
      }
    },
    'DENGUELÉ': {
      'Odienné': {
        'communes': ['Odienné', 'Bako', 'Bédi-Goazon', 'Borotou-Koro', 'Ganaoni', 'Gbéléban', 'Kaniasso', 'Kouto', 'Madinani', 'Minignan', 'Samatiguila', 'Séguélon', 'Tiémé', 'Touba'],
        'quartiers': {
          'Odienné': {
            'noms': ['Odienné Centre', 'Odienné Marché', 'Odienné Hôpital', 'Odienné Lycée', 'Odienné Mosquée', 'Odienné Résidentiel', 'Odienné Kabadougou', 'Odienné Samatiguila'],
            'sousQuartiers': {
              'Odienné Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Odienné Marché': ['Marché Principal', 'Marché Artisanat'],
              'Odienné Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Odienné Lycée': ['Lycée Technique'],
              'Odienné Mosquée': ['Grande Mosquée', 'Petite Mosquée'],
              'Odienné Résidentiel': ['Lotissement 1', 'Lotissement 2'],
              'Odienné Kabadougou': ['Kabadougou 1', 'Kabadougou 2'],
              'Odienné Samatiguila': ['Samatiguila Centre', 'Samatiguila Résidentiel']
            }
          },
          'Kouto': {
            'noms': ['Kouto Centre', 'Kouto Marché', 'Kouto Hôpital'],
            'sousQuartiers': {
              'Kouto Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Kouto Marché': ['Marché Principal'],
              'Kouto Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          },
          'Minignan': {
            'noms': ['Minignan Centre', 'Minignan Marché', 'Minignan Hôpital'],
            'sousQuartiers': {
              'Minignan Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Minignan Marché': ['Marché Principal'],
              'Minignan Hôpital': ['Centre de Santé', 'Police']
            }
          },
          'Touba': {
            'noms': ['Touba Centre', 'Touba Marché', 'Touba Mosquée', 'Touba Hôpital'],
            'sousQuartiers': {
              'Touba Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Touba Marché': ['Marché Principal'],
              'Touba Mosquée': ['Grande Mosquée', 'Petite Mosquée'],
              'Touba Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          }
        }
      }
    },
    'GÔH-DJIBOUA': {
      'Gagnoa': {
        'communes': ['Gagnoa', 'Bédiala', 'Dignago', 'Dougroupalé', 'Gboguhé', 'Guibéroua', 'Ouragahio', 'Ouaragahio', 'Séguié', 'Zoukougbeu'],
        'quartiers': {
          'Gagnoa': {
            'noms': ['Gagnoa Centre', 'Gagnoa Marché', 'Gagnoa Hôpital', 'Gagnoa Lycée', 'Gagnoa Cathédrale', 'Gagnoa Université', 'Gagnoa Résidentiel', 'Gagnoa Bété', 'Gagnoa Sodeci', 'Gagnoa CIE'],
            'sousQuartiers': {
              'Gagnoa Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Gagnoa Marché': ['Marché Principal', 'Marché Artisanat'],
              'Gagnoa Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Gagnoa Lycée': ['Lycée Technique', 'Lycée Général'],
              'Gagnoa Université': ['Campus Principal', 'Campus Est'],
              'Gagnoa Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Gagnoa Bété': ['Bété 1', 'Bété 2'],
              'Gagnoa Sodeci': ['Sodeci', 'Industriel'],
              'Gagnoa CIE': ['CIE 1', 'CIE 2', 'Logistique']
            }
          },
          'Ouaragahio': {
            'noms': ['Ouaragahio Centre', 'Ouaragahio Marché', 'Ouaragahio Hôpital'],
            'sousQuartiers': {
              'Ouaragahio Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Ouaragahio Marché': ['Marché Principal'],
              'Ouaragahio Hôpital': ['Hôpital Régional']
            }
          }
        }
      },
      'Divo': {
        'communes': ['Divo', 'Bocanda', 'Fresco', 'Guéyo', 'Hiré', 'Lakota', 'Nébo', 'Zikisso'],
        'quartiers': {
          'Divo': {
            'noms': ['Divo Centre', 'Divo Marché', 'Divo Hôpital', 'Divo Lycée', 'Divo Cathédrale', 'Divo Résidentiel', 'Divo Guéyo', 'Divo Hiré'],
            'sousQuartiers': {
              'Divo Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Divo Marché': ['Marché Principal', 'Marché Artisanat'],
              'Divo Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Divo Lycée': ['Lycée Technique'],
              'Divo Cathédrale': ['Cathédrale Extérieure', 'Cathédrale Intérieure'],
              'Divo Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Divo Guéyo': ['Guéyo 1', 'Guéyo 2'],
              'Divo Hiré': ['Hiré 1', 'Hiré 2']
            }
          },
          'Fresco': {
            'noms': ['Fresco Centre', 'Fresco Plage', 'Fresco Port', 'Fresco Marché', 'Fresco Hôpital'],
            'sousQuartiers': {
              'Fresco Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Fresco Plage': ['Plage Principale', 'Plage du Nord'],
              'Fresco Port': ['Port Principal', 'Quai 1', 'Quai 2'],
              'Fresco Marché': ['Marché Principal'],
              'Fresco Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          },
          'Lakota': {
            'noms': ['Lakota Centre', 'Lakota Marché', 'Lakota Hôpital', 'Lakota Lycée'],
            'sousQuartiers': {
              'Lakota Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Lakota Marché': ['Marché Principal'],
              'Lakota Hôpital': ['Centre de Santé', 'Police'],
              'Lakota Lycée': ['Lycée Technique']
            }
          }
        }
      }
    },
    'LACS': {
      'Yamoussoukro': {
        'communes': ['Yamoussoukro', 'Attiégouakro', 'Didivi', 'Djékanou', 'Kokumbo', 'Lolobo', 'M\'Batto', 'Ngokro', 'N\'Guessankro', 'Toumodi'],
        'quartiers': {
          'Yamoussoukro': {
            'noms': ['Yamoussoukro Centre', 'Yamoussoukro Basilique', 'Yamoussoukro Hôtel Président', 'Yamoussoukro Université', 'Yamoussoukro Marché', 'Yamoussoukro Hôpital', 'Yamoussoukro Résidentiel', 'Yamoussoukro Koko', 'Yamoussoukro Dioulakro', 'Yamoussoukro Attiékro'],
            'sousQuartiers': {
              'Yamoussoukro Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Yamoussoukro Basilique': ['Basilique Extérieure', 'Basilique Intérieure', 'Chapelle'],
              'Yamoussoukro Hôtel Président': ['Hôtel Central', 'Hôtel A', 'Hôtel B'],
              'Yamoussoukro Université': ['Campus Principal', 'Campus Est', 'Campus Ouest'],
              'Yamoussoukro Marché': ['Marché Principal', 'Marché Artisanat', 'Hall de l\'Etat'],
              'Yamoussoukro Hôpital': ['Hôpital Régional', 'Maternité', 'Centre de Santé'],
              'Yamoussoukro Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Yamoussoukro Koko': ['Koko 1', 'Koko 2', 'Résidentiel'],
              'Yamoussoukro Dioulakro': ['Dioulakro Centre', 'Dioulakro Résidentiel'],
              'Yamoussoukro Attiékro': ['Attiékro 1', 'Attiékro 2']
            }
          },
          'Toumodi': {
            'noms': ['Toumodi Centre', 'Toumodi Marché', 'Toumodi Hôpital', 'Toumodi Lycée'],
            'sousQuartiers': {
              'Toumodi Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Toumodi Marché': ['Marché Principal'],
              'Toumodi Hôpital': ['Centre de Santé', 'Police'],
              'Toumodi Lycée': ['Lycée Technique']
            }
          }
        }
      },
      'Dimbokro': {
        'communes': ['Dimbokro', 'Ananda', 'Bocanda', 'Kouassi-Kouassikro', 'M\'Bahiakro', 'N\'Gattakro', 'Prikro', 'Tanglan'],
        'quartiers': {
          'Dimbokro': {
            'noms': ['Dimbokro Centre', 'Dimbokro Marché', 'Dimbokro Hôpital', 'Dimbokro Lycée', 'Dimbokro Cathédrale', 'Dimbokro N\'Zi', 'Dimbokro Bettié'],
            'sousQuartiers': {
              'Dimbokro Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Dimbokro Marché': ['Marché Principal', 'Marché Artisanat'],
              'Dimbokro Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Dimbokro Lycée': ['Lycée Technique'],
              'Dimbokro Cathédrale': ['Cathédrale Extérieure', 'Cathédrale Intérieure'],
              'Dimbokro N\'Zi': ['N\'Zi Centre', 'N\'Zi Résidentiel'],
              'Dimbokro Bettié': ['Bettié Centre', 'Bettié Résidentiel']
            }
          }
        }
      }
    },
    'LAGUNES': {
      'Dabou': {
        'communes': ['Dabou', 'Allaba', 'Bapo', 'Bonoua', 'Désiré', 'Ébimpé', 'Grand-Lahou', 'Kpanda', 'Lopou', 'N\'Gatty', 'Tiebi'],
        'quartiers': {
          'Dabou': {
            'noms': ['Dabou Centre', 'Dabou Marché', 'Dabou Hôpital', 'Dabou Lycée', 'Dabou Cathédrale', 'Dabou Wharf', 'Dabou Lagune'],
            'sousQuartiers': {
              'Dabou Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Dabou Marché': ['Marché Principal', 'Marché Artisanat'],
              'Dabou Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Dabou Lycée': ['Lycée Technique'],
              'Dabou Cathédrale': ['Cathédrale Extérieure', 'Cathédrale Intérieure'],
              'Dabou Wharf': ['Wharf Principal', 'Quai 1', 'Quai 2'],
              'Dabou Lagune': ['Lagune Centre', 'Lagune Résidentiel']
            }
          },
          'Grand-Lahou': {
            'noms': ['Grand-Lahou Centre', 'Grand-Lahou Plage', 'Grand-Lahou Port', 'Grand-Lahou Marché', 'Grand-Lahou Hôpital'],
            'sousQuartiers': {
              'Grand-Lahou Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Grand-Lahou Plage': ['Plage Principale', 'Plage du Nord', 'Plage du Sud'],
              'Grand-Lahou Port': ['Port Principal', 'Quai 1', 'Quai 2'],
              'Grand-Lahou Marché': ['Marché Principal'],
              'Grand-Lahou Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          },
          'Bonoua': {
            'noms': ['Bonoua Centre', 'Bonoua Marché', 'Bonoua Hôpital', 'Bonoua Lycée'],
            'sousQuartiers': {
              'Bonoua Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Bonoua Marché': ['Marché Principal', 'Marché Artisanat'],
              'Bonoua Hôpital': ['Hôpital Régional'],
              'Bonoua Lycée': ['Lycée Technique']
            }
          }
        }
      },
      'Jacqueville': {
        'communes': ['Jacqueville', 'Attoutou', 'Brébo', 'Grand-Jack', 'Taboth'],
        'quartiers': {
          'Jacqueville': {
            'noms': ['Jacqueville Centre', 'Jacqueville Plage', 'Jacqueville Port', 'Jacqueville Marché', 'Jacqueville Hôpital'],
            'sousQuartiers': {
              'Jacqueville Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Jacqueville Plage': ['Plage Principale', 'Plage du Nord'],
              'Jacqueville Port': ['Port Principal', 'Quai 1', 'Quai 2'],
              'Jacqueville Marché': ['Marché Principal'],
              'Jacqueville Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          },
          'Attoutou': {
            'noms': ['Attoutou Centre', 'Attoutou Résidentiel'],
            'sousQuartiers': {
              'Attoutou Centre': ['Centre Ville', 'Police'],
              'Attoutou Résidentiel': ['Lotissement 1', 'Lotissement 2']
            }
          }
        }
      }
    },
    'MONTAGNES': {
      'Guiglo': {
        'communes': ['Guiglo', 'Bédy-Goazon', 'Diboké', 'Gbapleu', 'Guézon', 'Koua', 'Niézon', 'Péhé', 'Zagné'],
        'quartiers': {
          'Guiglo': {
            'noms': ['Guiglo Centre', 'Guiglo Marché', 'Guiglo Hôpital', 'Guiglo Lycée', 'Guiglo Cathédrale', 'Guiglo Cavally', 'Guiglo Résidentiel', 'Guiglo Université', 'Guiglo Zone Industrielle'],
            'sousQuartiers': {
              'Guiglo Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Guiglo Marché': ['Marché Principal', 'Marché Artisanat'],
              'Guiglo Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Guiglo Lycée': ['Lycée Technique'],
              'Guiglo Cathédrale': ['Cathédrale Extérieure', 'Cathédrale Intérieure'],
              'Guiglo Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Guiglo Université': ['Campus Principal', 'Campus Est'],
              'Guiglo Zone Industrielle': ['Zone 1', 'Zone 2', 'Zone 3']
            }
          }
        }
      }
    },
    'MATAM': {
      'Man': {
        'communes': ['Man', 'Bangolo', 'Biankouma', 'Danané', 'Fakobly', 'Goulaleu', 'Kouibly', 'Logoualé', 'Sangouiné', 'Sipilou', 'Zouan-Hounien'],
        'quartiers': {
          'Man': {
            'noms': ['Man Centre', 'Man Marché', 'Man Hôpital', 'Man Lycée', 'Man Cathédrale', 'Man Université', 'Man Résidentiel', 'Man Tonkpi', 'Man Gbêpleu', 'Man Yapleu', 'Man Zouan-Hounien', 'Man Koundi', 'Man Koubi', 'Man N\'Gouessou', 'Man Bounkou'],
            'sousQuartiers': {
              'Man Centre': ['Man PDG', 'Man HCP', 'Man Gendarmerie', 'Man Police', 'Man Hôtel de Ville'],
              'Man Marché': ['Marché Central', 'Marché Moderne', 'Marché Artisanat'],
              'Man Hôpital': ['Hôpital Régional', 'Maternité', 'Centre de Santé'],
              'Man Lycée': ['Lycée Technique', 'Lycée Général', 'Lycée Professionnel'],
              'Man Résidentiel': ['Zone Résidentielle Nord', 'Zone Résidentielle Sud', 'Lotissement Yopougon'],
              'Man Université': ['Université Félix Houphouët-Boigny', 'Institut Universitaire de Technologie', 'Faculté de Droit']
            }
          },
          'Bangolo': {
            'noms': ['Bangolo Centre', 'Bangolo Marché', 'Bangolo Hôpital', 'Bangolo Lycée', 'Bangolo Cathédrale', 'Bangolo Résidentiel', 'Bangolo Koundi', 'Bangolo N\'Gouessou', 'Bangolo Bounkou'],
            'sousQuartiers': {
              'Bangolo Centre': ['Bangolo Hôpital', 'Bangolo Police', 'Bangolo Mairie'],
              'Bangolo Marché': ['Marché Principal', 'Marché Artisanat'],
              'Bangolo Hôpital': ['Hôpital Régional de Bangolo'],
              'Bangolo Résidentiel': ['Quartier Résidentiel 1', 'Quartier Résidentiel 2', 'Lotissement Bangolo'],
              'Bangolo Koundi': ['Koundi', 'N\'Gouessou', 'Bounkou']
            }
          },
          'Biankouma': {
            'noms': ['Biankouma Centre', 'Biankouma Marché', 'Biankouma Hôpital', 'Biankouma Résidentiel', 'Biankouma Koundi', 'Biankouma N\'Gouessou'],
            'sousQuartiers': {
              'Biankouma Centre': ['Biankouma Police', 'Biankouma Mairie', 'Biankouma Hôpital'],
              'Biankouma Marché': ['Marché Principal', 'Marché Artisanat'],
              'Biankouma Hôpital': ['Centre Hospitalier Régional'],
              'Biankouma Résidentiel': ['Zone Résidentielle 1', 'Zone Résidentielle 2']
            }
          },
          'Danané': {
            'noms': ['Danané Centre', 'Danané Marché', 'Danané Hôpital', 'Danané Frontière', 'Danané Résidentiel', 'Danané Koundi', 'Danané N\'Gouessou'],
            'sousQuartiers': {
              'Danané Centre': ['Danané Police', 'Danané Mairie', 'Danané Hôpital'],
              'Danané Marché': ['Marché Principal', 'Marché Artisanat'],
              'Danané Hôpital': ['Centre Hospitalier'],
              'Danané Résidentiel': ['Zone Résidentielle 1', 'Zone Résidentielle 2'],
              'Danané Frontière': ['Point de Contrôle', 'Douane']
            }
          },
          'Fakobly': {
            'noms': ['Fakobly Centre', 'Fakobly Marché', 'Fakobly Hôpital', 'Fakobly Résidentiel', 'Fakobly Koundi', 'Fakobly N\'Gouessou'],
            'sousQuartiers': {
              'Fakobly Centre': ['Fakobly Police', 'Fakobly Mairie'],
              'Fakobly Marché': ['Marché Principal'],
              'Fakobly Hôpital': ['Centre de Santé'],
              'Fakobly Résidentiel': ['Lotissement Fakobly 1', 'Lotissement Fakobly 2']
            }
          },
          'Goulaleu': {
            'noms': ['Goulaleu Centre', 'Goulaleu Marché', 'Goulaleu Hôpital', 'Goulaleu Résidentiel', 'Goulaleu Koundi', 'Goulaleu N\'Gouessou'],
            'sousQuartiers': {
              'Goulaleu Centre': ['Goulaleu Police', 'Goulaleu Mairie'],
              'Goulaleu Marché': ['Marché Principal'],
              'Goulaleu Hôpital': ['Centre de Santé Rural'],
              'Goulaleu Résidentiel': ['Zone Résidentielle']
            }
          },
          'Kouibly': {
            'noms': ['Kouibly Centre', 'Kouibly Marché', 'Kouibly Hôpital', 'Kouibly Résidentiel', 'Kouibly Koundi', 'Kouibly N\'Gouessou'],
            'sousQuartiers': {
              'Kouibly Centre': ['Kouibly Police', 'Kouibly Mairie'],
              'Kouibly Marché': ['Marché Principal'],
              'Kouibly Hôpital': ['Centre de Santé'],
              'Kouibly Résidentiel': ['Lotissement Kouibly']
            }
          },
          'Logoualé': {
            'noms': ['Logoualé Centre', 'Logoualé Marché', 'Logoualé Hôpital', 'Logoualé Résidentiel', 'Logoualé Koundi', 'Logoualé N\'Gouessou'],
            'sousQuartiers': {
              'Logoualé Centre': ['Logoualé Police', 'Logoualé Mairie'],
              'Logoualé Marché': ['Marché Principal'],
              'Logoualé Hôpital': ['Centre de Santé Régional'],
              'Logoualé Résidentiel': ['Zone Résidentielle']
            }
          },
          'Sangouiné': {
            'noms': ['Sangouiné Centre', 'Sangouiné Marché', 'Sangouiné Hôpital', 'Sangouiné Résidentiel', 'Sangouiné Koundi', 'Sangouiné N\'Gouessou'],
            'sousQuartiers': {
              'Sangouiné Centre': ['Sangouiné Police', 'Sangouiné Mairie'],
              'Sangouiné Marché': ['Marché Principal'],
              'Sangouiné Hôpital': ['Centre de Santé'],
              'Sangouiné Résidentiel': ['Lotissement Sangouiné']
            }
          },
          'Sipilou': {
            'noms': ['Sipilou Centre', 'Sipilou Marché', 'Sipilou Hôpital', 'Sipilou Résidentiel', 'Sipilou Koundi', 'Sipilou N\'Gouessou'],
            'sousQuartiers': {
              'Sipilou Centre': ['Sipilou Police', 'Sipilou Mairie'],
              'Sipilou Marché': ['Marché Principal'],
              'Sipilou Hôpital': ['Centre de Santé'],
              'Sipilou Résidentiel': ['Zone Résidentielle']
            }
          },
          'Zouan-Hounien': {
            'noms': ['Zouan-Hounien Centre', 'Zouan-Hounien Marché', 'Zouan-Hounien Hôpital', 'Zouan-Hounien Résidentiel', 'Zouan-Hounien Koundi', 'Zouan-Hounien N\'Gouessou'],
            'sousQuartiers': {
              'Zouan-Hounien Centre': ['Zouan-Hounien Police', 'Zouan-Hounien Mairie'],
              'Zouan-Hounien Marché': ['Marché Principal'],
              'Zouan-Hounien Hôpital': ['Centre de Santé'],
              'Zouan-Hounien Résidentiel': ['Lotissement Zouan-Hounien'],
              'Zouan-Hounien Koundi': ['Koundi', 'N\'Gouessou']
            }
          }
        }
      }
    },
    'SASSANDRA-MARAHOUE': {
      'Daloa': {
        'communes': ['Daloa', 'Béhiri', 'Bogouiné', 'Bouaflé', 'Diboké', 'Gadouan', 'Gboguhé', 'Guéhiébly', 'Hiré', 'Issia', 'Kaziba', 'Kétro-Bassam', 'Kouibly', 'Lobakuya', 'Okrouyo', 'Saïoua', 'Vavoua', 'Zambakro', 'Zoukougbeu'],
        'quartiers': {
          'Daloa': {
            'noms': ['Daloa Centre', 'Daloa Marché', 'Daloa Hôpital', 'Daloa Lycée', 'Daloa Cathédrale', 'Daloa Université', 'Daloa Résidentiel', 'Daloa Bété', 'Daloa Lobakuya', 'Daloa Saïoua', 'Daloa Vavoua'],
            'sousQuartiers': {
              'Daloa Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Daloa Marché': ['Marché Principal', 'Marché Artisanat'],
              'Daloa Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Daloa Lycée': ['Lycée Technique'],
              'Daloa Cathédrale': ['Cathédrale Extérieure', 'Cathédrale Intérieure'],
              'Daloa Université': ['Campus Principal', 'Campus Est'],
              'Daloa Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Daloa Bété': ['Bété 1', 'Bété 2'],
              'Daloa Lobakuya': ['Lobakuya Centre', 'Lobakuya Résidentiel'],
              'Daloa Saïoua': ['Saïoua 1', 'Saïoua 2'],
              'Daloa Vavoua': ['Vavoua Centre', 'Vavoua Résidentiel'],
              'Daloa Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          },
          'Bouaflé': {
            'noms': ['Bouaflé Centre', 'Bouaflé Marché', 'Bouaflé Hôpital', 'Bouaflé Lycée', 'Bouaflé Marahoué'],
            'sousQuartiers': {
              'Bouaflé Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Bouaflé Marché': ['Marché Principal', 'Marché Artisanat'],
              'Bouaflé Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Bouaflé Lycée': ['Lycée Technique'],
              'Bouaflé Marahoué': ['Marahoué Centre', 'Marahoué Résidentiel']
            }
          },
          'Issia': {
            'noms': ['Issia Centre', 'Issia Marché', 'Issia Hôpital', 'Issia Lycée'],
            'sousQuartiers': {
              'Issia Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Issia Marché': ['Marché Principal'],
              'Issia Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Issia Lycée': ['Lycée Technique']
            }
          },
          'Vavoua': {
            'noms': ['Vavoua Centre', 'Vavoua Marché', 'Vavoua Hôpital', 'Vavoua Lycée'],
            'sousQuartiers': {
              'Vavoua Centre': ['Centre Ville', 'Police', 'Mairie'],
              'Vavoua Marché': ['Marché Principal'],
              'Vavoua Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Vavoua Lycée': ['Lycée Technique']
            }
          }
        }
      }
    },
    'SAVANES': {
      'Korhogo': {
        'communes': ['Korhogo', 'Bonguéra', 'Dikodougou', 'Ferkessédougou', 'Kani', 'Kasséré', 'Kong', 'Koumbala', 'Lataha', 'M\'Bengué', 'Napiéolédougou', 'Niofoin', 'Ouangolodougou', 'Pogo', 'Séguélon', 'Sihala', 'Sirasso', 'Tafiré', 'Tchologo', 'Tiéné', 'Tioroniaradougou'],
        'quartiers': {
          'Korhogo': {
            'noms': ['Korhogo Centre', 'Korhogo Marché', 'Korhogo Hôpital', 'Korhogo Lycée', 'Korhogo Université', 'Korhogo Cathédrale', 'Korhogo Mosquée', 'Korhogo Résidentiel', 'Korhogo Poro', 'Korhogo Senufo', 'Korhogo Tafiré'],
            'sousQuartiers': {
              'Korhogo Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Korhogo Marché': ['Marché Principal', 'Marché Artisanat', 'Hall de l\'Etat'],
              'Korhogo Hôpital': ['Hôpital Régional', 'Maternité', 'Centre de Santé'],
              'Korhogo Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Korhogo Poro': ['Poro 1', 'Poro 2', 'Secret'],
              'Korhogo Senufo': ['Senufo 1', 'Senufo 2', 'Résidentiel'],
              'Korhogo Tafiré': ['Tafiré 1', 'Tafiré 2', 'Rural']
            }
          },
          'Ferkessédougou': {
            'noms': ['Ferkessédougou Centre', 'Ferkessédougou Marché', 'Ferkessédougou Hôpital', 'Ferkessédougou Lycée', 'Ferkessédougou Frontière'],
            'sousQuartiers': {
              'Ferkessédougou Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Ferkessédougou Marché': ['Marché Principal', 'Marché Artisanat'],
              'Ferkessédougou Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Ferkessédougou Frontière': ['Frontière Est', 'Frontière Ouest']
            }
          },
          'Kong': {
            'noms': ['Kong Centre', 'Kong Marché', 'Kong Mosquée', 'Kong Historique'],
            'sousQuartiers': {
              'Kong Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Kong Marché': ['Marché Principal'],
              'Kong Mosquée': ['Grande Mosquée', 'Petite Mosquée'],
              'Kong Historique': ['Site Historique']
            }
          },
          'Ouangolodougou': {
            'noms': ['Ouangolodougou Centre', 'Ouangolodougou Marché', 'Ouangolodougou Frontière'],
            'sousQuartiers': {
              'Ouangolodougou Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Ouangolodougou Marché': ['Marché Principal'],
              'Ouangolodougou Frontière': ['Point de Contrôle', 'Douane']
            }
          }
        }
      }
    },
    'VALLÉE-DU-BANDAMA': {
      'Bouaké': {
        'communes': ['Bouaké', 'Béoumi', 'Bocanda', 'Botro', 'Brobo', 'Dabakala', 'Didiévi', 'Djébonoua', 'Katiola', 'Kong', 'Kouassi-Kouassikro', 'Lolobo', 'M\'Bahiakro', 'N\'Gattakro', 'Niamouéni', 'N\'Zikro', 'Prikro', 'Sakassou', 'Satama-Sokoro', 'Tanglan', 'Tiéllé', 'Toumodi'],
        'quartiers': {
          'Bouaké': {
            'noms': ['Bouaké Centre', 'Bouaké Marché', 'Bouaké Hôpital', 'Bouaké Lycée', 'Bouaké Université', 'Bouaké Cathédrale', 'Bouaké Mosquée', 'Bouaké Résidentiel', 'Bouaké Commerce', 'Bouaké Aéroport', 'Bouaké Dar-Es-Salam', 'Bouaké N\'Gattakro', 'Bouaké Air France', 'Bouaké Sodeci', 'Bouaké CIE', 'Bouaké Koko', 'Bouaké Kennedy', 'Bouaké Belleville', 'Bouaké Sokoura', 'Bouaké N\'Zi'],
            'sousQuartiers': {
              'Bouaké Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Bouaké Marché': ['Marché Principal', 'Marché Artisanat', 'Hall de l\'Etat'],
              'Bouaké Hôpital': ['Hôpital Régional', 'Maternité', 'Centre de Santé'],
              'Bouaké Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Bouaké Commerce': ['Zone Commerce', 'Artisanat'],
              'Bouaké Aéroport': ['Aéroport Terminal 1', 'Aéroport Terminal 2', 'Parking'],
              'Bouaké Sodeci': ['Sodeci', 'Industriel'],
              'Bouaké CIE': ['CIE 1', 'CIE 2', 'Logistique']
            }
          },
          'Béoumi': {
            'noms': ['Béoumi Centre', 'Béoumi Marché', 'Béoumi Hôpital', 'Béoumi Lycée'],
            'sousQuartiers': {
              'Béoumi Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Béoumi Marché': ['Marché Principal', 'Marché Artisanat'],
              'Béoumi Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Béoumi Lycée': ['Lycée Technique', 'Lycée Général']
            }
          },
          'Katiola': {
            'noms': ['Katiola Centre', 'Katiola Marché', 'Katiola Hôpital', 'Katiola Lycée', 'Katiola Mosquée'],
            'sousQuartiers': {
              'Katiola Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Katiola Marché': ['Marché Principal', 'Marché Artisanat'],
              'Katiola Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Katiola Mosquée': ['Grande Mosquée', 'Petite Mosquée']
            }
          },
          'Dabakala': {
            'noms': ['Dabakala Centre', 'Dabakala Marché', 'Dabakala Hôpital'],
            'sousQuartiers': {
              'Dabakala Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Dabakala Marché': ['Marché Principal', 'Marché Artisanat'],
              'Dabakala Hôpital': ['Centre de Santé']
            }
          },
          'Toumodi': {
            'noms': ['Toumodi Centre', 'Toumodi Marché', 'Toumodi Hôpital', 'Toumodi Lycée'],
            'sousQuartiers': {
              'Toumodi Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Toumodi Marché': ['Marché Principal'],
              'Toumodi Hôpital': ['Centre de Santé'],
              'Toumodi Lycée': ['Lycée Technique']
            }
          },
          'Sakassou': {
            'noms': ['Sakassou Centre', 'Sakassou Marché', 'Sakassou Hôpital'],
            'sousQuartiers': {
              'Sakassou Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Sakassou Marché': ['Marché Principal'],
              'Sakassou Hôpital': ['Centre de Santé']
            }
          }
        }
      }
    },
    'WORODOUGOU': {
      'Séguéla': {
        'communes': ['Séguéla', 'Bakou', 'Bako', 'Bédiala', 'Doukouyo', 'Gbon', 'Guéla', 'Kani', 'Kaniasso', 'Kéïta', 'Kong', 'Kouakro', 'M\'Bahiakro', 'N\'Gattakro', 'Ouassadougou', 'Sifié', 'Sikolo', 'Tahoré', 'Worofla'],
        'quartiers': {
          'Séguéla': {
            'noms': ['Séguéla Centre', 'Séguéla Marché', 'Séguéla Hôpital', 'Séguéla Lycée', 'Séguéla Cathédrale', 'Séguéla Mosquée', 'Séguéla Résidentiel', 'Séguéla Worodougou'],
            'sousQuartiers': {
              'Séguéla Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Séguéla Marché': ['Marché Principal', 'Marché Artisanat'],
              'Séguéla Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Séguéla Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Séguéla Worodougou': ['Sud', 'Nord', 'Est']
            }
          },
          'Kong': {
            'noms': ['Kong Centre', 'Kong Marché', 'Kong Mosquée', 'Kong Historique'],
            'sousQuartiers': {
              'Kong Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Kong Marché': ['Marché Principal'],
              'Kong Mosquée': ['Grande Mosquée', 'Petite Mosquée'],
              'Kong Historique': ['Site Historique']
            }
          }
        }
      }
    },
    'ZANZAN': {
      'Bondoukou': {
        'communes': ['Bondoukou', 'Amanvi', 'Bilimono', 'Bondo', 'Bouna', 'Kouassi-Datékro', 'Koun-Fao', 'N\'Gamou', 'Prikro', 'Saminé', 'Sorobango', 'Tanda', 'Tanglan', 'Téhini', 'Transua'],
        'quartiers': {
          'Bondoukou': {
            'noms': ['Bondoukou Centre', 'Bondoukou Marché', 'Bondoukou Hôpital', 'Bondoukou Lycée', 'Bondoukou Mosquée', 'Bondoukou Cathédrale', 'Bondoukou Résidentiel', 'Bondoukou Gontougo', 'Bondoukou Koulango'],
            'sousQuartiers': {
              'Bondoukou Centre': ['Centre Ville', 'Marché Central', 'Hôpital Régional'],
              'Bondoukou Marché': ['Marché Principal', 'Marché Artisanat'],
              'Bondoukou Hôpital': ['Hôpital Régional', 'Maternité'],
              'Bondoukou Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Bondoukou Gontougo': ['Gontougo 1', 'Gontougo 2'],
              'Bondoukou Koulango': ['Koulango Centre', 'Koulango Résidentiel']
            }
          },
          'Bouna': {
            'noms': ['Bouna Centre', 'Bouna Marché', 'Bouna Hôpital', 'Bouna Mosquée', 'Bouna Parc National'],
            'sousQuartiers': {
              'Bouna Centre': ['Centre Ville', 'Hôpital', 'Marché'],
              'Bouna Marché': ['Marché Principal', 'Marché Artisanat'],
              'Bouna Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Bouna Parc National': ['Entrée N', 'Entrée S', 'Touriste']
            }
          },
          'Tanda': {
            'noms': ['Tanda Centre', 'Tanda Marché', 'Tanda Hôpital', 'Tanda Frontière'],
            'sousQuartiers': {
              'Tanda Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Tanda Marché': ['Marché Principal', 'Marché Artisanat'],
              'Tanda Frontière': ['Point de Contrôle', 'Douane', 'Inspection']
            }
          },
          'Transua': {
            'noms': ['Transua Centre', 'Transua Marché', 'Transua Hôpital'],
            'sousQuartiers': {
              'Transua Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Transua Marché': ['Marché Principal'],
              'Transua Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          }
        }
      },
      'Ferkessédougou': {
        'communes': ['Ferkessédougou', 'Bonguéra', 'Dikodougou', 'Kani', 'Kasséré', 'Kong', 'Lataha', 'M\'Bengué', 'Napiéolédougou', 'Pogo', 'Séguélon', 'Sihala', 'Sirasso', 'Tafiré', 'Tchologo', 'Tiéné', 'Tioroniaradougou', 'Worofla'],
        'quartiers': {
          'Ferkessédougou': {
            'noms': ['Ferkessédougou Centre', 'Ferkessédougou Marché', 'Ferkessédougou Hôpital', 'Ferkessédougou Lycée', 'Ferkessédougou Frontière', 'Ferkessédougou Mosquée', 'Ferkessédougou Résidentiel'],
            'sousQuartiers': {
              'Ferkessédougou Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Ferkessédougou Marché': ['Marché Principal', 'Marché Artisanat', 'Hall de l\'Etat'],
              'Ferkessédougou Hôpital': ['Hôpital Régional', 'Maternité', 'Centre de Santé'],
              'Ferkessédougou Résidentiel': ['Quartier 1', 'Quartier 2', 'Lotissement'],
              'Ferkessédougou Frontière': ['Frontière Est', 'Frontière Ouest']
            }
          },
          'Kong': {
            'noms': ['Kong Centre', 'Kong Marché', 'Kong Mosquée', 'Kong Historique'],
            'sousQuartiers': {
              'Kong Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Kong Marché': ['Marché Principal', 'Marché Artisanat'],
              'Kong Mosquée': ['Grande Mosquée', 'Petite Mosquée'],
              'Kong Historique': ['Site Historique', 'Musée Rapproché']
            }
          },
          'Ouangolodougou': {
            'noms': ['Ouangolodougou Centre', 'Ouangolodougou Marché', 'Ouangolodougou Frontière'],
            'sousQuartiers': {
              'Ouangolodougou Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Ouangolodougou Marché': ['Marché Principal'],
              'Ouangolodougou Frontière': ['Point de Contrôle', 'Douane']
            }
          }
        }
      }
    },
    'ZANZAN': {
      'Bondoukou': {
        'communes': ['Bondoukou', 'Amanvi', 'Bilimono', 'Bondo', 'Bouna', 'Kouassi-Datékro', 'Koun-Fao', 'N\'Gamou', 'Prikro', 'Saminé', 'Sorobango', 'Tanda', 'Tanglan', 'Téhini', 'Transua'],
        'quartiers': {
          'Bondoukou': {
            'noms': ['Bondoukou Centre', 'Bondoukou Marché', 'Bondoukou Hôpital', 'Bondoukou Lycée', 'Bondoukou Mosquée', 'Bondoukou Cathédrale', 'Bondoukou Résidentiel', 'Bondoukou Gontougo', 'Bondoukou Koulango'],
            'sousQuartiers': {
              'Bondoukou Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Bondoukou Marché': ['Marché Principal', 'Marché Artisanat', 'Hall de l\'Etat'],
              'Bondoukou Hôpital': ['Hôpital Régional', 'Maternité', 'Centre de Santé'],
              'Bondoukou Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Bondoukou Gontougo': ['Gontougo 1', 'Gontougo 2', 'Résidentiel'],
              'Bondoukou Koulango': ['Koulango Centre', 'Koulango Résidentiel', 'Police']
            }
          },
          'Bouna': {
            'noms': ['Bouna Centre', 'Bouna Marché', 'Bouna Hôpital', 'Bouna Mosquée', 'Bouna Parc National'],
            'sousQuartiers': {
              'Bouna Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Bouna Marché': ['Marché Principal', 'Marché Artisanat'],
              'Bouna Hôpital': ['Hôpital Régional', 'Centre de Santé'],
              'Bouna Parc National': ['Entrée N', 'Entrée S', 'Tourisme', 'Sentier 1', 'Sentier 2']
            }
          },
          'Tanda': {
            'noms': ['Tanda Centre', 'Tanda Marché', 'Tanda Hôpital', 'Tanda Frontière'],
            'sousQuartiers': {
              'Tanda Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Tanda Marché': ['Marché Principal', 'Marché Artisanat'],
              'Tanda Hôpital': ['Centre de Santé', 'Police'],
              'Tanda Frontière': ['Point de Contrôle', 'Douane', 'Inspection Fiscale']
            }
          },
          'Transua': {
            'noms': ['Transua Centre', 'Transua Marché', 'Transua Hôpital'],
            'sousQuartiers': {
              'Transua Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Transua Marché': ['Marché Principal'],
              'Transua Hôpital': ['Hôpital Régional', 'Centre de Santé']
            }
          }
        }
      },
      'Ferkessédougou': {
        'communes': ['Ferkessédougou', 'Bonguéra', 'Dikodougou', 'Kani', 'Kasséré', 'Kong', 'Lataha', 'M\'Bengué', 'Napiéolédougou', 'Pogo', 'Séguélon', 'Sihala', 'Sirasso', 'Tafiré', 'Tchologo', 'Tiéné', 'Tioroniaradougou', 'Worofla'],
        'quartiers': {
          'Ferkessédougou': {
            'noms': ['Ferkessédougou Centre', 'Ferkessédougou Marché', 'Ferkessédougou Hôpital', 'Ferkessédougou Lycée', 'Ferkessédougou Frontière', 'Ferkessédougou Mosquée', 'Ferkessédougou Résidentiel'],
            'sousQuartiers': {
              'Ferkessédougou Centre': ['Centre Ville', 'Hôpital', 'Police', 'Mairie'],
              'Ferkessédougou Marché': ['Marché Principal', 'Marché Artisanat', 'Hall de l\'Etat'],
              'Ferkessédougou Hôpital': ['Hôpital Régional', 'Maternité', 'Centre de Santé'],
              'Ferkessédougou Résidentiel': ['Lotissement 1', 'Lotissement 2', 'Quartier Indépendant'],
              'Ferkessédougou Frontière': ['Frontière Est', 'Frontière Ouest']
            }
          },
          'Kong': {
            'noms': ['Kong Centre', 'Kong Marché', 'Kong Mosquée', 'Kong Historique'],
            'sousQuartiers': {
              'Kong Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Kong Marché': ['Marché Principal'],
              'Kong Mosquée': ['Grande Mosquée', 'Petite Mosquée'],
              'Kong Historique': ['Site Historique']
            }
          },
          'Ouangolodougou': {
            'noms': ['Ouangolodougou Centre', 'Ouangolodougou Marché', 'Ouangolodougou Frontière'],
            'sousQuartiers': {
              'Ouangolodougou Centre': ['Centre Ville', 'Hôpital', 'Police'],
              'Ouangolodougou Marché': ['Marché Principal'],
              'Ouangolodougou Frontière': ['Point de Contrôle', 'Douane']
            }
          }
        }
      }
    }
  };

  const towns = Object.entries(regions).flatMap(([region, towns]) =>
    Object.entries(towns).flatMap(([town, data]) => ({ town, region, communes: data.communes || [], quartiers: data.quartiers || {} }))
  );

  const nominatimRegionMap = {
    'abidjan': 'ABIDJAN', 'agrhymos': 'ABIDJAN', 'bouaké': 'VALLÉE-DU-BANDAMA',
    'sassandra': 'BAS-SASSANDRA', 'san-pedro': 'BAS-SASSANDRA',
    'comoe': 'COMOÉ', 'bongouanou': 'COMOÉ', 'abengourou': 'COMOÉ',
    'odienné': 'DENGUELÉ',
    'gagnoa': 'GÔH-DJIBOUA', 'divo': 'GÔH-DJIBOUA',
    'yamoussoukro': 'LACS', 'dimbokro': 'LACS',
    'jacqueville': 'LAGUNES', 'dabou': 'LAGUNES',
    'man': 'MATAM', 'guiglo': 'MONTAGNES',
    'daloa': 'SASSANDRA-MARAHOUE', 'bouaflé': 'SASSANDRA-MARAHOUE',
    'korhogo': 'SAVANES', 'ferkessedougou': 'SAVANES',
    'seguela': 'WORODOUGOU',
    'bondoukou': 'ZANZAN', 'bouna': 'ZANZAN'
  };

  const regionFromNominatim = (name) => {
    if (!name) return '';
    const lower = name.toLowerCase();
    if (nominatimRegionMap[lower]) return nominatimRegionMap[lower];
    for (const key of Object.keys(nominatimRegionMap)) {
      if (lower.includes(key) || key.includes(lower)) return nominatimRegionMap[key];
    }
    return name.toUpperCase().replace(/[^A-Z\-]/g, '');
  };

  window.getCommunes = (town) => towns.find(t => t.town === town)?.communes || [];
  window.getQuartiers = (town) => {
    const quartiers = towns.find(t => t.town === town)?.quartiers || {};
    const result = {};
    for (const [commune, data] of Object.entries(quartiers)) {
      if (Array.isArray(data)) {
        result[commune] = data;
      } else if (data.noms) {
        result[commune] = data.noms;
      }
    }
    return result;
  };
  window.getSousQuartiers = (town, commune) => {
    const quartiers = towns.find(t => t.town === town)?.quartiers || {};
    const data = quartiers[commune];
    if (data && data.sousQuartiers) {
      return data.sousQuartiers;
    }
    return {};
  };
  window.getAllQuartiers = (town) => {
    const quartiers = towns.find(t => t.town === town)?.quartiers || {};
    const result = {};
    for (const [commune, data] of Object.entries(quartiers)) {
      if (data.noms) {
        result[commune] = { noms: data.noms, sousQuartiers: data.sousQuartiers || {} };
      } else if (Array.isArray(data)) {
        result[commune] = { noms: data, sousQuartiers: {} };
      }
    }
    return result;
  };

  window.ciGeo = { regions, towns, nominatimRegionMap, regionFromNominatim };
  window.regionFromNominatim = regionFromNominatim;

  window.getGeolocation = function(callback) {
    if (!navigator.geolocation) {
      callback({ error: 'La géolocalisation n’est pas supportée par ce navigateur.' });
      return;
    }
    const resolvePosition = async (position) => {
      const coords = {
        latitude: Number(position.coords.latitude.toFixed(6)),
        longitude: Number(position.coords.longitude.toFixed(6)),
        accuracy: Math.round(position.coords.accuracy || 0)
      };
      if (window.Capacitor?.isNativePlatform?.() && !window.confirm(
        'Envoyer ces coordonnées à Nominatim (OpenStreetMap) pour rechercher une adresse ? Annuler conserve le relevé GPS sans transmettre la position à ce service.'
      )) {
        callback({ coordinates: coords });
        return;
      }
      let place = {};
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.latitude}&lon=${coords.longitude}&accept-language=fr`,
          { headers: { Accept: 'application/json' } }
        );
        if (res.ok) {
          const data = await res.json();
          const a = data.address || {};
          place = {
            city: a.city || a.town || a.village || a.state || '',
            commune: a.suburb || a.city_district || a.municipality || a.county || '',
            quartier: a.neighbourhood || a.quarter || a.hamlet || '',
            address: data.display_name || [a.road, a.suburb, a.city || a.town].filter(Boolean).join(', ')
          };
        }
      } catch {}
      callback({ coordinates: coords, ...place });
    };
    const formatError = (err) => {
      if (err.code === 1) return 'Accès GPS refusé. Autorisez la géolocalisation dans votre navigateur.';
      if (err.code === 2) return 'Position GPS indisponible. Vérifiez que la localisation de l’appareil est activée.';
      if (err.code === 3) return 'Délai GPS dépassé. Réessayez près d’une fenêtre ou activez le GPS.';
      return err.message || 'Erreur de géolocalisation.';
    };
    navigator.geolocation.getCurrentPosition(
      resolvePosition,
      (err) => {
        // Fallback basse précision si la haute précision échoue ou expire
        if (err.code === 2 || err.code === 3) {
          navigator.geolocation.getCurrentPosition(
            resolvePosition,
            (err2) => callback({ error: formatError(err2) }),
            { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
          );
        } else {
          callback({ error: formatError(err) });
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

})();