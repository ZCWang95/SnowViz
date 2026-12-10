function update_basemaps(date){

    if(!('dft' in active_layers))
      active_layers['dft'] = true;

    try{
      var new_date  = get_date(date);
      const [startDateStr, endDateStr] = new_date.split('_');
      planet_url = PLANET_TILES_URL + '/ps_biweekly_visual_subscription_'+new_date+'_mosaic/gmap/{z}/{x}/{y}.png';
      biweekly_label = formatDateRange(startDateStr,endDateStr);
      imagery.setUrl(planet_url);
      imagery.name = 'Imagery';
      if(!('Imagery' in active_layers))
        active_layers['Imagery'] = false;
      }
      catch (error) {
        imagery.name = 'Imagery';      
        active_layers['Imagery'] = false;
    }
  
    // console.log('date',date);
    daily_label = formatDateRange(date);
    set_ps_daily_date(date);
    ps_daily.name = 'PlanetScope';
    if(!('PlanetScope' in active_layers))
      active_layers['PlanetScope'] = false;

  }
  