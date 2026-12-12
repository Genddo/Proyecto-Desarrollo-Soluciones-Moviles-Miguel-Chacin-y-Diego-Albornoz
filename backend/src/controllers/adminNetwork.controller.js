const adminNetworkService =
  require('../services/adminNetwork.service');

function handleError(res, error) {
  return res
    .status(error.statusCode || 500)
    .json({
      success: false,
      message:
        error.message ||
        'Ocurrió un error en la operación.'
    });
}

// =====================================================
// LINEAS
// =====================================================

async function getLines(req, res) {
  try {
    const data =
      await adminNetworkService.getLines();

    return res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function createLine(req, res) {
  try {
    const data =
      await adminNetworkService.createLine(
        req.body
      );

    return res.status(201).json({
      success: true,
      message:
        'Línea creada correctamente.',
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function updateLine(req, res) {
  try {
    const data =
      await adminNetworkService.updateLine(
        req.params.idLinea,
        req.body
      );

    return res.status(200).json({
      success: true,
      message:
        'Línea actualizada correctamente.',
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// =====================================================
// PARADEROS
// =====================================================

async function getStops(req, res) {
  try {
    const data =
      await adminNetworkService.getStops();

    return res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function createStop(req, res) {
  try {
    const data =
      await adminNetworkService.createStop(
        req.body
      );

    return res.status(201).json({
      success: true,
      message:
        'Paradero creado correctamente.',
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function updateStop(req, res) {
  try {
    const data =
      await adminNetworkService.updateStop(
        req.params.idParadero,
        req.body
      );

    return res.status(200).json({
      success: true,
      message:
        'Paradero actualizado correctamente.',
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// =====================================================
// RECORRIDOS
// =====================================================

async function getRoutes(req, res) {
  try {
    const data =
      await adminNetworkService.getRoutes();

    return res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function getRouteDetail(
  req,
  res
) {
  try {
    const data =
      await adminNetworkService.getRouteDetail(
        req.params.idRecorrido
      );

    return res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function createRoute(req, res) {
  try {
    const data =
      await adminNetworkService.createRoute(
        req.body
      );

    return res.status(201).json({
      success: true,
      message:
        'Recorrido creado correctamente.',
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function updateRoute(req, res) {
  try {
    const data =
      await adminNetworkService.updateRoute(
        req.params.idRecorrido,
        req.body
      );

    return res.status(200).json({
      success: true,
      message:
        'Recorrido actualizado correctamente.',
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// =====================================================
// PARADEROS DEL RECORRIDO
// =====================================================

async function setRouteStops(
  req,
  res
) {
  try {
    const data =
      await adminNetworkService.setRouteStops(
        req.params.idRecorrido,
        req.body.paraderos
      );

    return res.status(200).json({
      success: true,
      message:
        'Paraderos del recorrido actualizados correctamente.',
      data
    });
  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = {
  getLines,
  createLine,
  updateLine,

  getStops,
  createStop,
  updateStop,

  getRoutes,
  getRouteDetail,
  createRoute,
  updateRoute,

  setRouteStops
};